import { useEffect, useRef, useState, useCallback } from 'react';
import { notifyExerciseComplete, notifyRestFinished, notifyWorkoutComplete } from '../utils/notifications';
import { playSetCompleteSound } from '../utils/audio';
import type { Exercise, CompletedSet } from '../types';
import { useAppContext } from '../contexts/AppContext';

export type WorkoutPhase = 'idle' | 'exercising' | 'resting' | 'exercise_done' | 'workout_done';

interface WorkoutTimerState {
  phase: WorkoutPhase;
  currentExerciseIndex: number;
  currentSetIndex: number; // 0-based
  restTimeRemaining: number;
  isRestPaused: boolean;
  completedSets: CompletedSet[];
  startTime: Date | null;
  elapsedSeconds: number;
  visualAlert: string | null;
}

export function useWorkoutTimer(exercises: Exercise[]) {
  const { settings, showToast } = useAppContext();
  const [state, setState] = useState<WorkoutTimerState>({
    phase: 'idle',
    currentExerciseIndex: 0,
    currentSetIndex: 0,
    restTimeRemaining: 0,
    isRestPaused: false,
    completedSets: [],
    startTime: null,
    elapsedSeconds: 0,
    visualAlert: null,
  });

  const restIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const elapsedIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const currentExercise = exercises[state.currentExerciseIndex] ?? null;
  const totalExercises = exercises.length;

  // Elapsed timer
  useEffect(() => {
    if (state.phase === 'idle' || state.phase === 'workout_done') return;
    elapsedIntervalRef.current = setInterval(() => {
      setState((s) => ({ ...s, elapsedSeconds: s.elapsedSeconds + 1 }));
    }, 1000);
    return () => {
      if (elapsedIntervalRef.current) clearInterval(elapsedIntervalRef.current);
    };
  }, [state.phase]);

  // Rest countdown
  const startRestCountdown = useCallback((seconds: number) => {
    if (restIntervalRef.current) clearInterval(restIntervalRef.current);
    setState((s) => ({ ...s, phase: 'resting', restTimeRemaining: seconds, isRestPaused: false }));

    restIntervalRef.current = setInterval(() => {
      setState((s) => {
        if (s.isRestPaused) return s;
        if (s.restTimeRemaining <= 1) {
          clearInterval(restIntervalRef.current!);
          notifyRestFinished({
            soundEnabled: settings.soundEnabled,
            vibrationEnabled: settings.vibrationEnabled,
            onVisualAlert: (msg) => setState((prev) => ({ ...prev, visualAlert: msg })),
          });
          return {
            ...s,
            phase: 'exercising',
            restTimeRemaining: 0,
            visualAlert: 'Descanse concluído!',
          };
        }
        return { ...s, restTimeRemaining: s.restTimeRemaining - 1 };
      });
    }, 1000);
  }, [settings.soundEnabled, settings.vibrationEnabled]);

  function clearVisualAlert() {
    setState((s) => ({ ...s, visualAlert: null }));
  }

  function startWorkout() {
    setState((s) => ({
      ...s,
      phase: 'exercising',
      currentExerciseIndex: 0,
      currentSetIndex: 0,
      completedSets: [],
      startTime: new Date(),
      elapsedSeconds: 0,
    }));
  }

  function completeSet(overrideReps?: string, overrideLoad?: string) {
    if (!currentExercise) return;

    const set: CompletedSet = {
      exerciseId: currentExercise.id!,
      exerciseName: currentExercise.name,
      setNumber: state.currentSetIndex + 1,
      reps: overrideReps ?? currentExercise.reps,
      load: overrideLoad ?? currentExercise.load,
      completedAt: new Date().toISOString(),
    };

    if (settings.soundEnabled) playSetCompleteSound();

    const isLastSet = state.currentSetIndex + 1 >= currentExercise.sets;
    const isLastExercise = state.currentExerciseIndex + 1 >= totalExercises;

    setState((s) => ({
      ...s,
      completedSets: [...s.completedSets, set],
      currentSetIndex: isLastSet ? 0 : s.currentSetIndex + 1,
      currentExerciseIndex: isLastSet && !isLastExercise ? s.currentExerciseIndex + 1 : s.currentExerciseIndex,
      phase: isLastSet && isLastExercise ? 'workout_done' : isLastSet ? 'exercise_done' : 'exercising',
    }));

    if (isLastSet && isLastExercise) {
      void notifyWorkoutComplete({
        soundEnabled: settings.soundEnabled,
        vibrationEnabled: settings.vibrationEnabled,
        onVisualAlert: (msg) => setState((prev) => ({ ...prev, visualAlert: msg })),
      });
      return;
    }

    if (isLastSet) {
      void notifyExerciseComplete(currentExercise.name, {
        soundEnabled: settings.soundEnabled,
        vibrationEnabled: settings.vibrationEnabled,
        onVisualAlert: (msg) => setState((prev) => ({ ...prev, visualAlert: msg })),
      });
    }

    if (!isLastSet) {
      startRestCountdown(currentExercise.restSeconds);
    }
  }

  function goToNextExercise() {
    if (!currentExercise) return;
    setState((s) => ({
      ...s,
      currentExerciseIndex:
        s.phase === 'exercise_done'
          ? s.currentExerciseIndex
          : Math.min(s.currentExerciseIndex + 1, Math.max(totalExercises - 1, 0)),
      phase: 'exercising',
      currentSetIndex: 0,
      restTimeRemaining: 0,
      isRestPaused: false,
    }));
    if (restIntervalRef.current) clearInterval(restIntervalRef.current);
  }

  function goPrevExercise() {
    if (state.currentExerciseIndex === 0) return;
    setState((s) => ({
      ...s,
      currentExerciseIndex: s.currentExerciseIndex - 1,
      currentSetIndex: 0,
      phase: 'exercising',
      restTimeRemaining: 0,
      isRestPaused: false,
    }));
    if (restIntervalRef.current) clearInterval(restIntervalRef.current);
  }

  function skipRest() {
    if (restIntervalRef.current) clearInterval(restIntervalRef.current);
    setState((s) => ({ ...s, phase: 'exercising', restTimeRemaining: 0 }));
  }

  function pauseRest() {
    setState((s) => ({ ...s, isRestPaused: true }));
  }

  function resumeRest() {
    setState((s) => ({ ...s, isRestPaused: false }));
  }

  function adjustRest(seconds: number) {
    setState((s) => ({
      ...s,
      restTimeRemaining: Math.max(0, s.restTimeRemaining + seconds),
    }));
  }

  function restartRest() {
    if (!currentExercise) return;
    startRestCountdown(currentExercise.restSeconds);
  }

  function startRestManually() {
    if (!currentExercise) return;
    startRestCountdown(currentExercise.restSeconds);
  }

  function finishWorkout() {
    if (restIntervalRef.current) clearInterval(restIntervalRef.current);
    if (elapsedIntervalRef.current) clearInterval(elapsedIntervalRef.current);
    void notifyWorkoutComplete({
      soundEnabled: settings.soundEnabled,
      vibrationEnabled: settings.vibrationEnabled,
      onVisualAlert: (msg) => setState((prev) => ({ ...prev, visualAlert: msg })),
    });
    setState((s) => ({ ...s, phase: 'workout_done' }));
  }

  useEffect(() => {
    return () => {
      if (restIntervalRef.current) clearInterval(restIntervalRef.current);
      if (elapsedIntervalRef.current) clearInterval(elapsedIntervalRef.current);
    };
  }, []);

  return {
    ...state,
    currentExercise,
    totalExercises,
    nextExercise: exercises[state.currentExerciseIndex + 1] ?? null,
    startWorkout,
    completeSet,
    goToNextExercise,
    goPrevExercise,
    skipRest,
    pauseRest,
    resumeRest,
    adjustRest,
    restartRest,
    startRestManually,
    finishWorkout,
    clearVisualAlert,
    showToast,
  };
}
