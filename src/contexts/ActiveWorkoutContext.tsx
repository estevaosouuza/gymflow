import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { db } from '../db/database';
import { useAppContext } from './AppContext';
import {
  type ActiveWorkoutExerciseState,
  type ActiveWorkoutState,
  type CompletedSet,
  type Exercise,
  type ExerciseType,
  type ExerciseLoadChange,
  type ExerciseRuntimeSnapshot,
  type SocialShareSummary,
  type LibraryExercise,
  type WorkoutDay,
  type WorkoutHistory,
  type WorkoutPlan,
  type WorkoutSummary,
} from '../types';
import { estimateWorkoutCalories, getLoadTrend } from '../utils/calculations';
import { findBestImageByExerciseName } from '../data/exerciseImageLibrary';
import {
  notifyExerciseComplete,
  notifyRestFinished,
  notifyWorkoutComplete,
  requestNotificationPermission,
} from '../utils/notifications';
import { playSetCompleteSound } from '../utils/audio';

const STORAGE_KEY = 'gym.active-workout.v1';

interface PersistedSession {
  state: ActiveWorkoutState;
  plan: WorkoutPlan;
  day: WorkoutDay;
  exercises: Exercise[];
  initialLoads: Record<number, string | undefined>;
  currentExerciseElapsedSeconds: number;
}

interface SessionData {
  state: ActiveWorkoutState;
  plan: WorkoutPlan;
  day: WorkoutDay;
  exercises: Exercise[];
  initialLoads: Record<number, string | undefined>;
  currentExerciseElapsedSeconds: number;
}

interface ActiveWorkoutContextValue {
  activeWorkout: ActiveWorkoutState | null;
  activePlan: WorkoutPlan | null;
  activeDay: WorkoutDay | null;
  workoutExercises: Exercise[];
  currentExercise: Exercise | null;
  nextExercise: Exercise | null;
  checklist: ExerciseRuntimeSnapshot[];
  summary: WorkoutSummary | null;
  socialShareSummary: SocialShareSummary | null;
  hasActiveWorkout: boolean;
  isCurrentExerciseTimed: boolean;
  currentExerciseElapsedSeconds: number;
  hydrateSession: (plan: WorkoutPlan, day: WorkoutDay, exercises: Exercise[]) => void;
  resetSession: () => void;
  startWorkout: () => Promise<void>;
  completeSet: (overrideReps?: string, overrideLoad?: string) => void;
  undoLastSet: () => void;
  markCurrentAsPending: () => void;
  selectExerciseById: (exerciseId: number) => void;
  goToNextExercise: () => void;
  goPrevExercise: () => void;
  startRestManually: () => void;
  skipRest: () => void;
  pauseRest: () => void;
  resumeRest: () => void;
  adjustRest: (seconds: number) => void;
  restartRest: () => void;
  updateCurrentLoad: (load: string) => void;
  startTimedExercise: () => void;
  pauseTimedExercise: () => void;
  resumeTimedExercise: () => void;
  restartTimedExercise: () => void;
  finishTimedExercise: () => void;
  replaceCurrentExercise: (exercise: LibraryExercise, scope: 'today' | 'definitive') => Promise<boolean>;
  finishWorkout: (options?: { completedScheduledDate?: string }) => Promise<WorkoutHistory | null>;
  clearVisualAlert: () => void;
}

const ActiveWorkoutContext = createContext<ActiveWorkoutContextValue | null>(null);

function cloneExercises(exercises: Exercise[]): Exercise[] {
  return exercises.map((exercise) => ({ ...exercise }));
}

function buildReplacementOptions(
  type: ExerciseType,
  exerciseName: string,
  currentExercise: Exercise,
): Pick<Exercise, 'sets' | 'reps' | 'restSeconds' | 'executionTimeSeconds'> {
  const normalizedName = exerciseName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const timedKeywords = [
    'prancha',
    'esteira',
    'eliptico',
    'bicicleta',
    'corrida',
    'caminhada',
    'polichinelo',
    'corda',
  ];

  const isTimedByName = timedKeywords.some((keyword) => normalizedName.includes(keyword));
  const isTimedType = type === 'cardio' || type === 'running' || type === 'warmup' || isTimedByName;
  if (isTimedType) {
    return {
      sets: 1,
      reps: 'Tempo',
      restSeconds: 0,
      executionTimeSeconds: (currentExercise.executionTimeSeconds ?? 0) > 0 ? currentExercise.executionTimeSeconds : 600,
    };
  }

  const wasTimed = (currentExercise.executionTimeSeconds ?? 0) > 0;
  return {
    sets: wasTimed ? 3 : Math.max(1, currentExercise.sets || 3),
    reps: wasTimed ? '12' : (currentExercise.reps || '12'),
    restSeconds: currentExercise.restSeconds > 0 ? currentExercise.restSeconds : 60,
    executionTimeSeconds: undefined,
  };
}

function getUnresolvedIndexes(exerciseStates: ActiveWorkoutExerciseState[]): number[] {
  return exerciseStates
    .map((state, index) => ({ state, index }))
    .filter(({ state }) => state.status !== 'completed')
    .map(({ index }) => index);
}

function getNextSmartIndex(currentIndex: number, exerciseStates: ActiveWorkoutExerciseState[]): number | null {
  const unresolvedAhead = exerciseStates
    .map((state, index) => ({ state, index }))
    .filter(({ state, index }) => index > currentIndex && state.status !== 'completed')
    .map(({ index }) => index);

  if (unresolvedAhead.length) return unresolvedAhead[0];

  const unresolvedAnywhere = getUnresolvedIndexes(exerciseStates);
  if (!unresolvedAnywhere.length) return null;
  return unresolvedAnywhere[0];
}

function buildInitialState(plan: WorkoutPlan, day: WorkoutDay, exercises: Exercise[]): ActiveWorkoutState {
  const now = new Date().toISOString();
  const firstExerciseId = exercises[0]?.id;

  return {
    planId: plan.id!,
    planName: plan.name,
    dayId: day.id!,
    dayName: day.name,
    startedAt: now,
    phase: 'idle',
    currentExerciseIndex: 0,
    currentSetIndex: 0,
    restTimeRemaining: 0,
    isRestPaused: false,
    prepCountdownRemaining: 5,
    timedRemainingSeconds: 0,
    isTimedPaused: false,
    totalRestSeconds: 0,
    activeTimeSeconds: 0,
    elapsedSeconds: 0,
    completedSets: [],
    exerciseStates: exercises.map((exercise, index) => ({
      exerciseId: exercise.id!,
      status: index === 0 && firstExerciseId ? 'in_progress' : 'pending',
      completedSets: 0,
      load: exercise.load,
    })),
    visualAlert: null,
  };
}

function toExerciseSnapshots(exercises: Exercise[], state: ActiveWorkoutState): ExerciseRuntimeSnapshot[] {
  return exercises.map((exercise, index) => {
    const runtime = state.exerciseStates[index];
    const latestSet = [...state.completedSets]
      .reverse()
      .find((set) => set.exerciseId === exercise.id);

    return {
      exerciseId: exercise.id!,
      exerciseName: exercise.name,
      order: exercise.order,
      status: runtime?.status ?? 'pending',
      totalSets: exercise.sets,
      completedSets: runtime?.completedSets ?? 0,
      plannedReps: exercise.reps,
      performedReps: latestSet?.reps,
      plannedLoad: exercise.load,
      usedLoad: runtime?.load,
      executionTimeSeconds: exercise.executionTimeSeconds,
      restSeconds: exercise.restSeconds,
      startedAt: runtime?.startedAt,
      completedAt: runtime?.completedAt,
      skippedAt: runtime?.skippedAt,
    };
  });
}

function createShareSummary(planName: string, dayName: string, summary: WorkoutSummary): SocialShareSummary {
  const phrases = [
    'Consistencia vence motivacao.',
    'Um treino de cada vez.',
    'Hoje ficou melhor que ontem.',
    'Disciplina em alta.',
  ];
  const phrase = phrases[new Date().getDate() % phrases.length];

  return {
    title: 'Treino concluido',
    subtitle: `${planName} - ${dayName}`,
    completedExercises: summary.completedExercises,
    estimatedCalories: summary.estimatedCalories,
    phrase,
    dateLabel: new Date().toLocaleDateString('pt-BR'),
  };
}

function persistSession(session: SessionData | null): void {
  if (!session) {
    localStorage.removeItem(STORAGE_KEY);
    return;
  }

  const payload: PersistedSession = {
    state: session.state,
    plan: session.plan,
    day: session.day,
    exercises: session.exercises,
    initialLoads: session.initialLoads,
    currentExerciseElapsedSeconds: session.currentExerciseElapsedSeconds,
  };

  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

function restoreSession(): SessionData | null {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as PersistedSession;
    if (!parsed?.state || !parsed?.plan || !parsed?.day || !parsed?.exercises?.length) return null;
    return {
      state: parsed.state,
      plan: parsed.plan,
      day: parsed.day,
      exercises: parsed.exercises,
      initialLoads: parsed.initialLoads ?? {},
      currentExerciseElapsedSeconds: parsed.currentExerciseElapsedSeconds ?? 0,
    };
  } catch {
    return null;
  }
}

export function ActiveWorkoutProvider({ children }: { children: ReactNode }) {
  const { settings, showToast } = useAppContext();

  const [session, setSession] = useState<SessionData | null>(() => restoreSession());
  const [summary, setSummary] = useState<WorkoutSummary | null>(null);
  const [socialShareSummary, setSocialShareSummary] = useState<SocialShareSummary | null>(null);

  const restIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const prepIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timedIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const elapsedIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activeTimerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const restEndsAtRef = useRef<number | null>(null);
  const restLastTickAtRef = useRef<number | null>(null);
  const timedEndsAtRef = useRef<number | null>(null);
  const timedLastTickAtRef = useRef<number | null>(null);

  const clearIntervals = useCallback(() => {
    if (restIntervalRef.current) clearInterval(restIntervalRef.current);
    if (prepIntervalRef.current) clearInterval(prepIntervalRef.current);
    if (timedIntervalRef.current) clearInterval(timedIntervalRef.current);
    if (elapsedIntervalRef.current) clearInterval(elapsedIntervalRef.current);
    if (activeTimerIntervalRef.current) clearInterval(activeTimerIntervalRef.current);
    restEndsAtRef.current = null;
    restLastTickAtRef.current = null;
    timedEndsAtRef.current = null;
    timedLastTickAtRef.current = null;
  }, []);

  useEffect(() => {
    persistSession(session);
  }, [session]);

  useEffect(() => {
    return () => {
      clearIntervals();
    };
  }, [clearIntervals]);

  useEffect(() => {
    if (!session) return;
    const phase = session.state.phase;
    if (phase === 'idle' || phase === 'workout_done') return;

    if (elapsedIntervalRef.current) clearInterval(elapsedIntervalRef.current);
    elapsedIntervalRef.current = setInterval(() => {
      setSession((prev) => {
        if (!prev) return prev;
        if (prev.state.phase === 'idle' || prev.state.phase === 'workout_done') return prev;
        return {
          ...prev,
          state: {
            ...prev.state,
            elapsedSeconds: prev.state.elapsedSeconds + 1,
          },
        };
      });
    }, 1000);

    return () => {
      if (elapsedIntervalRef.current) clearInterval(elapsedIntervalRef.current);
    };
  }, [session?.state.phase]);

  useEffect(() => {
    if (!session) return;
    const phase = session.state.phase;
    if (!['exercising', 'timed_exercising', 'prep_countdown'].includes(phase)) return;

    if (activeTimerIntervalRef.current) clearInterval(activeTimerIntervalRef.current);
    activeTimerIntervalRef.current = setInterval(() => {
      setSession((prev) => {
        if (!prev) return prev;
        if (!['exercising', 'timed_exercising', 'prep_countdown'].includes(prev.state.phase)) return prev;
        return {
          ...prev,
          currentExerciseElapsedSeconds: prev.currentExerciseElapsedSeconds + 1,
          state: {
            ...prev.state,
            activeTimeSeconds: prev.state.activeTimeSeconds + 1,
          },
        };
      });
    }, 1000);

    return () => {
      if (activeTimerIntervalRef.current) clearInterval(activeTimerIntervalRef.current);
    };
  }, [session?.state.phase]);

  const currentExercise = useMemo(() => {
    if (!session) return null;
    return session.exercises[session.state.currentExerciseIndex] ?? null;
  }, [session]);

  const nextExercise = useMemo(() => {
    if (!session) return null;
    const nextIndex = getNextSmartIndex(session.state.currentExerciseIndex, session.state.exerciseStates);
    if (nextIndex == null) return null;
    return session.exercises[nextIndex] ?? null;
  }, [session]);

  const checklist = useMemo(() => {
    if (!session) return [];
    return toExerciseSnapshots(session.exercises, session.state);
  }, [session]);

  const mutateState = useCallback((recipe: (data: SessionData) => SessionData | null) => {
    setSession((prev) => {
      if (!prev) return prev;
      return recipe(prev);
    });
  }, []);

  const hydrateSession = useCallback((plan: WorkoutPlan, day: WorkoutDay, exercises: Exercise[]) => {
    const normalized = cloneExercises(exercises).sort((a, b) => a.order - b.order);

    setSession((prev) => {
      if (
        prev &&
        prev.state.planId === plan.id &&
        prev.state.dayId === day.id &&
        prev.state.phase !== 'workout_done'
      ) {
        const mergedExercises = normalized.map((exercise, index) => {
          const runtime = prev.state.exerciseStates[index];
          if (!runtime) return exercise;
          return { ...exercise, load: runtime.load ?? exercise.load };
        });

        return {
          ...prev,
          plan,
          day,
          exercises: mergedExercises,
        };
      }

      const initialLoads: Record<number, string | undefined> = {};
      for (const exercise of normalized) {
        if (exercise.id) initialLoads[exercise.id] = exercise.load;
      }

      return {
        plan,
        day,
        exercises: normalized,
        state: buildInitialState(plan, day, normalized),
        initialLoads,
        currentExerciseElapsedSeconds: 0,
      };
    });
  }, []);

  const resetSession = useCallback(() => {
    clearIntervals();
    setSession(null);
    setSummary(null);
    setSocialShareSummary(null);
  }, [clearIntervals]);

  const clearVisualAlert = useCallback(() => {
    mutateState((prev) => ({
      ...prev,
      state: {
        ...prev.state,
        visualAlert: null,
      },
    }));
  }, [mutateState]);

  const moveToExerciseIndex = useCallback((index: number) => {
    mutateState((prev) => {
      const bounded = Math.max(0, Math.min(index, prev.exercises.length - 1));
      const target = prev.exercises[bounded];
      if (!target) return prev;

      const nextStates = prev.state.exerciseStates.map((exerciseState, idx) => {
        if (idx === bounded && exerciseState.status !== 'completed') {
          return {
            ...exerciseState,
            status: 'in_progress' as const,
            startedAt: exerciseState.startedAt ?? new Date().toISOString(),
          };
        }
        if (idx !== bounded && exerciseState.status === 'in_progress') {
          return { ...exerciseState, status: 'pending' as const };
        }
        return exerciseState;
      });

      return {
        ...prev,
        currentExerciseElapsedSeconds: 0,
        state: {
          ...prev.state,
          currentExerciseIndex: bounded,
          currentSetIndex: nextStates[bounded].completedSets,
          restTimeRemaining: 0,
          isRestPaused: false,
          timedRemainingSeconds: target.executionTimeSeconds ?? 0,
          prepCountdownRemaining: 5,
          isTimedPaused: false,
          phase: 'exercising',
          exerciseStates: nextStates,
        },
      };
    });
  }, [mutateState]);

  const startWorkout = useCallback(async () => {
    if (!session) return;

    try {
      await requestNotificationPermission();
    } catch {
      // ignore permission errors
    }

    mutateState((prev) => {
      const nextStates = [...prev.state.exerciseStates];
      if (nextStates[0] && nextStates[0].status !== 'completed') {
        nextStates[0] = {
          ...nextStates[0],
          status: 'in_progress',
          startedAt: nextStates[0].startedAt ?? new Date().toISOString(),
        };
      }

      return {
        ...prev,
        state: {
          ...prev.state,
          phase: 'exercising',
          startedAt: prev.state.startedAt || new Date().toISOString(),
          exerciseStates: nextStates,
          visualAlert: null,
        },
      };
    });
  }, [mutateState, session]);

  const syncRestCountdown = useCallback(() => {
    setSession((prev) => {
      if (!prev) return prev;
      if (prev.state.phase !== 'resting' || prev.state.isRestPaused) return prev;

      const now = Date.now();
      if (restEndsAtRef.current == null) {
        restEndsAtRef.current = now + (prev.state.restTimeRemaining * 1000);
      }
      const nextRemaining = Math.max(0, Math.ceil((restEndsAtRef.current - now) / 1000));
      const consumedSeconds = Math.max(0, prev.state.restTimeRemaining - nextRemaining);
      if (consumedSeconds <= 0 && nextRemaining > 0) return prev;

      if (nextRemaining === 0) {
        restEndsAtRef.current = null;
        restLastTickAtRef.current = null;
        if (restIntervalRef.current) {
          clearInterval(restIntervalRef.current);
          restIntervalRef.current = null;
        }

        void notifyRestFinished({
          soundEnabled: settings.soundEnabled,
          vibrationEnabled: settings.vibrationEnabled,
          onVisualAlert: (message) => {
            setSession((inner) => {
              if (!inner) return inner;
              return {
                ...inner,
                state: {
                  ...inner.state,
                  visualAlert: message,
                },
              };
            });
          },
        });

        return {
          ...prev,
          state: {
            ...prev.state,
            phase: 'exercising',
            restTimeRemaining: 0,
            totalRestSeconds: prev.state.totalRestSeconds + consumedSeconds,
            visualAlert: 'Descanso finalizado',
          },
        };
      }

      return {
        ...prev,
        state: {
          ...prev.state,
          restTimeRemaining: nextRemaining,
          totalRestSeconds: prev.state.totalRestSeconds + consumedSeconds,
        },
      };
    });
  }, [settings.soundEnabled, settings.vibrationEnabled]);

  const startRestCountdown = useCallback((seconds: number) => {
    if (restIntervalRef.current) clearInterval(restIntervalRef.current);
    restEndsAtRef.current = Date.now() + (Math.max(0, seconds) * 1000);
    restLastTickAtRef.current = Date.now();

    mutateState((prev) => ({
      ...prev,
      state: {
        ...prev.state,
        phase: 'resting',
        restTimeRemaining: Math.max(0, seconds),
        isRestPaused: false,
      },
    }));

    restIntervalRef.current = setInterval(() => {
      syncRestCountdown();
    }, 250);
  }, [mutateState, syncRestCountdown]);

  const completeSet = useCallback((overrideReps?: string, overrideLoad?: string) => {
    if (!session || !currentExercise) return;

    const exerciseIndex = session.state.currentExerciseIndex;
    const runtime = session.state.exerciseStates[exerciseIndex];
    if (!runtime) return;

    const setNumber = runtime.completedSets + 1;
    const usedLoad = overrideLoad ?? runtime.load ?? currentExercise.load;

    const set: CompletedSet = {
      exerciseId: currentExercise.id!,
      exerciseName: currentExercise.name,
      setNumber,
      reps: overrideReps ?? currentExercise.reps,
      load: usedLoad,
      completedAt: new Date().toISOString(),
    };

    if (settings.soundEnabled) playSetCompleteSound();

    mutateState((prev) => {
      const now = new Date().toISOString();
      const nextStates = [...prev.state.exerciseStates];
      const current = nextStates[exerciseIndex];
      const nextCompletedSets = current.completedSets + 1;
      const completedExercise = nextCompletedSets >= currentExercise.sets;

      nextStates[exerciseIndex] = {
        ...current,
        status: completedExercise ? 'completed' : 'in_progress',
        completedSets: nextCompletedSets,
        load: usedLoad,
        completedAt: completedExercise ? now : undefined,
      };

      const nextExercises = [...prev.exercises];
      nextExercises[exerciseIndex] = {
        ...nextExercises[exerciseIndex],
        load: usedLoad,
      };

      if (!completedExercise) {
        return {
          ...prev,
          exercises: nextExercises,
          state: {
            ...prev.state,
            currentSetIndex: nextCompletedSets,
            completedSets: [...prev.state.completedSets, set],
            exerciseStates: nextStates,
          },
        };
      }

      const nextIndex = getNextSmartIndex(exerciseIndex, nextStates);
      const workoutDone = nextIndex == null;
      if (nextIndex != null && nextStates[nextIndex].status !== 'completed') {
        nextStates[nextIndex] = {
          ...nextStates[nextIndex],
          status: 'in_progress',
          startedAt: nextStates[nextIndex].startedAt ?? now,
        };
      }

      return {
        ...prev,
        exercises: nextExercises,
        currentExerciseElapsedSeconds: 0,
        state: {
          ...prev.state,
          phase: workoutDone ? 'workout_done' : 'exercising',
          currentExerciseIndex: nextIndex ?? prev.state.currentExerciseIndex,
          currentSetIndex: nextIndex != null ? nextStates[nextIndex].completedSets : 0,
          completedSets: [...prev.state.completedSets, set],
          exerciseStates: nextStates,
          visualAlert: workoutDone ? 'Treino concluido! Excelente trabalho!' : `Exercicio ${currentExercise.name} concluido!`,
        },
      };
    });

    if (setNumber >= currentExercise.sets) {
      void notifyExerciseComplete(currentExercise.name, {
        soundEnabled: settings.soundEnabled,
        vibrationEnabled: settings.vibrationEnabled,
      });
    } else {
      startRestCountdown(currentExercise.restSeconds);
    }
  }, [currentExercise, mutateState, session, settings.soundEnabled, settings.vibrationEnabled, startRestCountdown]);

  const undoLastSet = useCallback(() => {
    if (!session || session.state.completedSets.length === 0) {
      showToast('Nenhuma série concluída para desfazer', 'warning');
      return;
    }

    clearIntervals();

    mutateState((prev) => {
      if (!prev.state.completedSets.length) return prev;

      const lastSet = prev.state.completedSets[prev.state.completedSets.length - 1];
      const targetIndex = prev.exercises.findIndex((exercise) => exercise.id === lastSet.exerciseId);
      if (targetIndex < 0) return prev;

      const nextCompletedSets = prev.state.completedSets.slice(0, -1);
      const nextStates = [...prev.state.exerciseStates];

      const targetState = nextStates[targetIndex];
      const revertedSetCount = Math.max(0, targetState.completedSets - 1);
      nextStates[targetIndex] = {
        ...targetState,
        status: 'in_progress',
        completedSets: revertedSetCount,
        completedAt: undefined,
      };

      const currentIndex = prev.state.currentExerciseIndex;
      if (currentIndex !== targetIndex && nextStates[currentIndex]?.status === 'in_progress' && nextStates[currentIndex].completedSets === 0) {
        nextStates[currentIndex] = {
          ...nextStates[currentIndex],
          status: 'pending',
        };
      }

      return {
        ...prev,
        currentExerciseElapsedSeconds: 0,
        state: {
          ...prev.state,
          phase: 'exercising',
          currentExerciseIndex: targetIndex,
          currentSetIndex: revertedSetCount,
          restTimeRemaining: 0,
          isRestPaused: false,
          prepCountdownRemaining: 5,
          isTimedPaused: false,
          completedSets: nextCompletedSets,
          exerciseStates: nextStates,
          visualAlert: 'Última série desfeita.',
        },
      };
    });

    showToast('Última série desfeita', 'info');
  }, [clearIntervals, mutateState, session, showToast]);

  const markCurrentAsPending = useCallback(() => {
    if (!session) return;
    const currentIndex = session.state.currentExerciseIndex;

    mutateState((prev) => {
      const now = new Date().toISOString();
      const nextStates = [...prev.state.exerciseStates];
      nextStates[currentIndex] = {
        ...nextStates[currentIndex],
        status: 'skipped',
        skippedAt: now,
      };

      const nextIndex = getNextSmartIndex(currentIndex, nextStates);
      if (nextIndex == null) return prev;

      nextStates[nextIndex] = {
        ...nextStates[nextIndex],
        status: nextStates[nextIndex].status === 'completed' ? 'completed' : 'in_progress',
        startedAt: nextStates[nextIndex].startedAt ?? now,
      };

      return {
        ...prev,
        currentExerciseElapsedSeconds: 0,
        state: {
          ...prev.state,
          currentExerciseIndex: nextIndex,
          currentSetIndex: nextStates[nextIndex].completedSets,
          phase: 'exercising',
          exerciseStates: nextStates,
          visualAlert: 'Exercicio marcado como pendente.',
        },
      };
    });
  }, [mutateState, session]);

  const selectExerciseById = useCallback((exerciseId: number) => {
    if (!session) return;
    const index = session.exercises.findIndex((exercise) => exercise.id === exerciseId);
    if (index < 0) return;
    moveToExerciseIndex(index);
  }, [moveToExerciseIndex, session]);

  const goToNextExercise = useCallback(() => {
    if (!session) return;
    const nextIndex = getNextSmartIndex(session.state.currentExerciseIndex, session.state.exerciseStates);
    if (nextIndex == null) return;
    moveToExerciseIndex(nextIndex);
  }, [moveToExerciseIndex, session]);

  const goPrevExercise = useCallback(() => {
    if (!session) return;

    const previous = session.state.exerciseStates
      .map((state, index) => ({ state, index }))
      .filter(({ index }) => index < session.state.currentExerciseIndex)
      .map(({ index }) => index)
      .pop();

    if (previous == null) return;
    moveToExerciseIndex(previous);
  }, [moveToExerciseIndex, session]);

  const skipRest = useCallback(() => {
    if (restIntervalRef.current) clearInterval(restIntervalRef.current);
    restEndsAtRef.current = null;
    restLastTickAtRef.current = null;
    mutateState((prev) => ({
      ...prev,
      state: {
        ...prev.state,
        phase: 'exercising',
        restTimeRemaining: 0,
      },
    }));
  }, [mutateState]);

  const pauseRest = useCallback(() => {
    restEndsAtRef.current = null;
    restLastTickAtRef.current = null;
    mutateState((prev) => ({
      ...prev,
      state: {
        ...prev.state,
        isRestPaused: true,
      },
    }));
  }, [mutateState]);

  const resumeRest = useCallback(() => {
    mutateState((prev) => {
      restEndsAtRef.current = Date.now() + (prev.state.restTimeRemaining * 1000);
      restLastTickAtRef.current = Date.now();
      return {
        ...prev,
        state: {
          ...prev.state,
          isRestPaused: false,
        },
      };
    });
  }, [mutateState]);

  const adjustRest = useCallback((seconds: number) => {
    mutateState((prev) => {
      const nextRemaining = Math.max(0, prev.state.restTimeRemaining + seconds);
      if (prev.state.phase === 'resting' && !prev.state.isRestPaused) {
        restEndsAtRef.current = Date.now() + (nextRemaining * 1000);
        restLastTickAtRef.current = Date.now();
      }

      return {
        ...prev,
        state: {
          ...prev.state,
          restTimeRemaining: nextRemaining,
        },
      };
    });
  }, [mutateState]);

  const restartRest = useCallback(() => {
    if (!currentExercise) return;
    startRestCountdown(currentExercise.restSeconds);
  }, [currentExercise, startRestCountdown]);

  const startRestManually = useCallback(() => {
    if (!currentExercise) return;
    startRestCountdown(currentExercise.restSeconds);
  }, [currentExercise, startRestCountdown]);

  const updateCurrentLoad = useCallback((load: string) => {
    if (!session) return;
    mutateState((prev) => {
      const index = prev.state.currentExerciseIndex;
      const nextStates = [...prev.state.exerciseStates];
      nextStates[index] = {
        ...nextStates[index],
        load,
      };

      const nextExercises = [...prev.exercises];
      nextExercises[index] = {
        ...nextExercises[index],
        load,
      };

      return {
        ...prev,
        exercises: nextExercises,
        state: {
          ...prev.state,
          exerciseStates: nextStates,
        },
      };
    });

    const currentId = session.exercises[session.state.currentExerciseIndex]?.id;
    if (currentId) {
      const ts = new Date().toISOString();
      void db.exercises.update(currentId, {
        load,
        updatedAt: ts,
      });
    }
  }, [mutateState, session]);

  const startTimedExercise = useCallback(() => {
    if (!session || !currentExercise) return;
    const timedTotal = currentExercise.executionTimeSeconds ?? 0;
    if (timedTotal <= 0) return;

    if (prepIntervalRef.current) clearInterval(prepIntervalRef.current);

    mutateState((prev) => ({
      ...prev,
      state: {
        ...prev.state,
        phase: 'prep_countdown',
        prepCountdownRemaining: 5,
        timedRemainingSeconds: timedTotal,
        isTimedPaused: false,
      },
    }));

    prepIntervalRef.current = setInterval(() => {
      setSession((prev) => {
        if (!prev) return prev;
        if (prev.state.phase !== 'prep_countdown') return prev;

        if (prev.state.prepCountdownRemaining <= 1) {
          clearInterval(prepIntervalRef.current!);
          timedEndsAtRef.current = Date.now() + (timedTotal * 1000);
          timedLastTickAtRef.current = Date.now();
          return {
            ...prev,
            state: {
              ...prev.state,
              phase: 'timed_exercising',
              prepCountdownRemaining: 0,
              timedRemainingSeconds: timedTotal,
              isTimedPaused: false,
              visualAlert: 'Iniciou!',
            },
          };
        }

        return {
          ...prev,
          state: {
            ...prev.state,
            prepCountdownRemaining: prev.state.prepCountdownRemaining - 1,
          },
        };
      });
    }, 1000);
  }, [currentExercise, mutateState, session]);

  useEffect(() => {
    if (!session || session.state.phase !== 'prep_countdown') return;

    if (prepIntervalRef.current) clearInterval(prepIntervalRef.current);
    prepIntervalRef.current = setInterval(() => {
      setSession((prev) => {
        if (!prev) return prev;
        if (prev.state.phase !== 'prep_countdown') return prev;

        const timedTotal = prev.exercises[prev.state.currentExerciseIndex]?.executionTimeSeconds ?? 0;
        if (prev.state.prepCountdownRemaining <= 1) {
          if (prepIntervalRef.current) {
            clearInterval(prepIntervalRef.current);
            prepIntervalRef.current = null;
          }
          timedEndsAtRef.current = Date.now() + (timedTotal * 1000);
          timedLastTickAtRef.current = Date.now();
          return {
            ...prev,
            state: {
              ...prev.state,
              phase: 'timed_exercising',
              prepCountdownRemaining: 0,
              timedRemainingSeconds: timedTotal,
              isTimedPaused: false,
              visualAlert: 'Iniciou!',
            },
          };
        }

        return {
          ...prev,
          state: {
            ...prev.state,
            prepCountdownRemaining: prev.state.prepCountdownRemaining - 1,
          },
        };
      });
    }, 1000);

    return () => {
      if (prepIntervalRef.current) {
        clearInterval(prepIntervalRef.current);
        prepIntervalRef.current = null;
      }
    };
  }, [session?.state.phase]);

  const syncTimedCountdown = useCallback(() => {
    setSession((prev) => {
      if (!prev) return prev;
      if (prev.state.phase !== 'timed_exercising' || prev.state.isTimedPaused) return prev;

      const now = Date.now();
      if (timedEndsAtRef.current == null) {
        timedEndsAtRef.current = now + (prev.state.timedRemainingSeconds * 1000);
      }
      const nextRemaining = Math.max(0, Math.ceil((timedEndsAtRef.current - now) / 1000));
      if (nextRemaining === prev.state.timedRemainingSeconds && nextRemaining > 0) return prev;

      if (nextRemaining === 0) {
        timedEndsAtRef.current = null;
        timedLastTickAtRef.current = null;
        if (timedIntervalRef.current) {
          clearInterval(timedIntervalRef.current);
          timedIntervalRef.current = null;
        }
      }

      return {
        ...prev,
        state: {
          ...prev.state,
          timedRemainingSeconds: nextRemaining,
        },
      };
    });
  }, []);

  useEffect(() => {
    if (!session || session.state.phase !== 'timed_exercising') return;

    if (timedIntervalRef.current) clearInterval(timedIntervalRef.current);
    timedIntervalRef.current = setInterval(() => {
      syncTimedCountdown();
    }, 250);

    return () => {
      if (timedIntervalRef.current) clearInterval(timedIntervalRef.current);
    };
  }, [session?.state.phase, syncTimedCountdown]);

  useEffect(() => {
    if (!session || session.state.phase !== 'resting' || session.state.isRestPaused) return;

    if (restIntervalRef.current) clearInterval(restIntervalRef.current);
    restEndsAtRef.current = Date.now() + (Math.max(0, session.state.restTimeRemaining) * 1000);
    restLastTickAtRef.current = Date.now();
    restIntervalRef.current = setInterval(() => {
      syncRestCountdown();
    }, 250);

    return () => {
      if (restIntervalRef.current) {
        clearInterval(restIntervalRef.current);
        restIntervalRef.current = null;
      }
    };
  }, [session?.state.phase, session?.state.isRestPaused, session?.state.restTimeRemaining, syncRestCountdown]);

  useEffect(() => {
    const handleVisibilityOrFocus = () => {
      syncRestCountdown();
      syncTimedCountdown();
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, [syncRestCountdown, syncTimedCountdown]);

  useEffect(() => {
    if (!session || session.state.phase !== 'timed_exercising') return;
    if (session.state.timedRemainingSeconds !== 0) return;

    completeSet(`${currentExercise?.executionTimeSeconds ?? 0}s`, currentExercise?.load);
  }, [completeSet, currentExercise, session]);

  const pauseTimedExercise = useCallback(() => {
    timedEndsAtRef.current = null;
    timedLastTickAtRef.current = null;
    mutateState((prev) => ({
      ...prev,
      state: {
        ...prev.state,
        isTimedPaused: true,
      },
    }));
  }, [mutateState]);

  const resumeTimedExercise = useCallback(() => {
    mutateState((prev) => {
      timedEndsAtRef.current = Date.now() + (prev.state.timedRemainingSeconds * 1000);
      timedLastTickAtRef.current = Date.now();
      return {
        ...prev,
        state: {
          ...prev.state,
          isTimedPaused: false,
        },
      };
    });
  }, [mutateState]);

  const restartTimedExercise = useCallback(() => {
    if (!currentExercise) return;
    timedEndsAtRef.current = Date.now() + ((currentExercise.executionTimeSeconds ?? 0) * 1000);
    timedLastTickAtRef.current = Date.now();
    mutateState((prev) => ({
      ...prev,
      state: {
        ...prev.state,
        phase: 'timed_exercising',
        timedRemainingSeconds: currentExercise.executionTimeSeconds ?? 0,
        isTimedPaused: false,
      },
    }));
  }, [currentExercise, mutateState]);

  const finishTimedExercise = useCallback(() => {
    completeSet(`${currentExercise?.executionTimeSeconds ?? 0}s`, currentExercise?.load);
  }, [completeSet, currentExercise]);

  const replaceCurrentExercise = useCallback(async (exercise: LibraryExercise, scope: 'today' | 'definitive'): Promise<boolean> => {
    try {
      if (!session) return false;
      const index = session.state.currentExerciseIndex;
      const current = session.exercises[index];
      if (!current) return false;

      const ts = new Date().toISOString();
      const replacementOptions = buildReplacementOptions(exercise.type, exercise.name, current);
      const fallbackImage = findBestImageByExerciseName(exercise.name);
      const nextMedia = exercise.media ?? (fallbackImage ? {
        type: 'image' as const,
        dataUrl: fallbackImage.dataUrl,
        name: fallbackImage.fileName,
      } : undefined);

      mutateState((prev) => {
        const nextExercises = [...prev.exercises];
        const nextExerciseStates = [...prev.state.exerciseStates];
        const currentExerciseId = nextExerciseStates[index]?.exerciseId;
        const nextCompletedSets = currentExerciseId
          ? prev.state.completedSets.filter((set) => set.exerciseId !== currentExerciseId)
          : prev.state.completedSets;

        nextExercises[index] = {
          ...nextExercises[index],
          name: exercise.name,
          muscleGroup: exercise.muscleGroup,
          type: exercise.type,
          sets: replacementOptions.sets,
          reps: replacementOptions.reps,
          restSeconds: replacementOptions.restSeconds,
          executionTimeSeconds: replacementOptions.executionTimeSeconds,
          media: nextMedia,
          notes: nextExercises[index].notes || exercise.description || '',
        };

        if (nextExerciseStates[index]) {
          nextExerciseStates[index] = {
            ...nextExerciseStates[index],
            completedSets: 0,
            status: 'in_progress',
          };
        }

        return {
          ...prev,
          exercises: nextExercises,
          state: {
            ...prev.state,
            currentSetIndex: 0,
            completedSets: nextCompletedSets,
            exerciseStates: nextExerciseStates,
            visualAlert: `Exercicio trocado para ${exercise.name}`,
          },
        };
      });

      if (scope === 'definitive') {
        if (!current.id) {
          return false;
        }

        const updated = await db.exercises.update(current.id, {
          name: exercise.name,
          muscleGroup: exercise.muscleGroup,
          type: exercise.type,
          sets: replacementOptions.sets,
          reps: replacementOptions.reps,
          restSeconds: replacementOptions.restSeconds,
          executionTimeSeconds: replacementOptions.executionTimeSeconds,
          media: nextMedia,
          notes: current.notes || exercise.description || current.notes,
          updatedAt: ts,
        });

        if (!updated) {
          return false;
        }
      }

      return true;
    } catch {
      return false;
    }
  }, [mutateState, session]);

  const finishWorkout = useCallback(async (options?: { completedScheduledDate?: string }): Promise<WorkoutHistory | null> => {
    if (!session) return null;

    clearIntervals();

    const now = new Date().toISOString();
    const exerciseSnapshots = toExerciseSnapshots(session.exercises, session.state);

    const skippedExerciseIds = exerciseSnapshots
      .filter((snapshot) => snapshot.status === 'skipped')
      .map((snapshot) => snapshot.exerciseId);

    const pendingExerciseIds = exerciseSnapshots
      .filter((snapshot) => snapshot.status === 'pending')
      .map((snapshot) => snapshot.exerciseId);

    const loadChanges: ExerciseLoadChange[] = session.exercises.map((exercise) => {
      const previousLoad = session.initialLoads[exercise.id!];
      const currentLoad = session.state.exerciseStates.find((item) => item.exerciseId === exercise.id)?.load ?? exercise.load;
      return {
        exerciseId: exercise.id!,
        exerciseName: exercise.name,
        previousLoad,
        currentLoad,
        trend: getLoadTrend(previousLoad, currentLoad),
      };
    });

    const profile = await db.profiles.toCollection().first();
    const lastMeasurement = await db.measurements.orderBy('date').last();
    const estimatedCalories = estimateWorkoutCalories({
      weightKg: lastMeasurement?.weight,
      gender: profile?.gender,
      durationSeconds: session.state.elapsedSeconds,
      activeTimeSeconds: session.state.activeTimeSeconds,
      restTimeSeconds: session.state.totalRestSeconds,
      intensity: 'moderate',
    });

    const workoutSummary: WorkoutSummary = {
      totalExercises: session.exercises.length,
      completedExercises: exerciseSnapshots.filter((item) => item.status === 'completed').length,
      skippedExercises: skippedExerciseIds.length,
      pendingExercises: pendingExerciseIds.length,
      totalSetsCompleted: session.state.completedSets.length,
      activeTimeSeconds: session.state.activeTimeSeconds,
      totalRestSeconds: session.state.totalRestSeconds,
      estimatedCalories,
      loadChanges,
    };

    const record: Omit<WorkoutHistory, 'id'> = {
      planId: session.plan.id!,
      planName: session.plan.name,
      dayId: session.day.id!,
      dayName: session.day.name,
      date: now,
      completedScheduledDate: options?.completedScheduledDate,
      durationSeconds: session.state.elapsedSeconds,
      completedSets: session.state.completedSets,
      exerciseSnapshots,
      skippedExerciseIds,
      pendingExerciseIds,
      loadChanges,
      activeTimeSeconds: session.state.activeTimeSeconds,
      totalRestSeconds: session.state.totalRestSeconds,
      estimatedCalories,
      workoutSummary,
      notes: '',
      createdAt: now,
    };

    const historyId = await db.history.add(record);

    const changedLoads = loadChanges.filter((change) => change.previousLoad !== change.currentLoad);
    for (const change of changedLoads) {
      await db.exercises.update(change.exerciseId, {
        load: change.currentLoad,
        updatedAt: now,
      });
    }

    await notifyWorkoutComplete({
      soundEnabled: settings.soundEnabled,
      vibrationEnabled: settings.vibrationEnabled,
    });

    const saved: WorkoutHistory = { ...record, id: historyId };

    setSummary(workoutSummary);
    setSocialShareSummary(createShareSummary(session.plan.name, session.day.name, workoutSummary));
    setSession((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        state: {
          ...prev.state,
          phase: 'workout_done',
          visualAlert: 'Treino concluido! Historico salvo.',
        },
      };
    });

    showToast('Treino finalizado e salvo no historico', 'success');
    return saved;
  }, [clearIntervals, session, settings.soundEnabled, settings.vibrationEnabled, showToast]);

  const value: ActiveWorkoutContextValue = {
    activeWorkout: session?.state ?? null,
    activePlan: session?.plan ?? null,
    activeDay: session?.day ?? null,
    workoutExercises: session?.exercises ?? [],
    currentExercise,
    nextExercise,
    checklist,
    summary,
    socialShareSummary,
    hasActiveWorkout: !!session && session.state.phase !== 'workout_done',
    isCurrentExerciseTimed: !!currentExercise && (currentExercise.executionTimeSeconds ?? 0) > 0,
    currentExerciseElapsedSeconds: session?.currentExerciseElapsedSeconds ?? 0,
    hydrateSession,
    resetSession,
    startWorkout,
    completeSet,
    undoLastSet,
    markCurrentAsPending,
    selectExerciseById,
    goToNextExercise,
    goPrevExercise,
    startRestManually,
    skipRest,
    pauseRest,
    resumeRest,
    adjustRest,
    restartRest,
    updateCurrentLoad,
    startTimedExercise,
    pauseTimedExercise,
    resumeTimedExercise,
    restartTimedExercise,
    finishTimedExercise,
    replaceCurrentExercise,
    finishWorkout,
    clearVisualAlert,
  };

  return <ActiveWorkoutContext.Provider value={value}>{children}</ActiveWorkoutContext.Provider>;
}

export function useActiveWorkout(): ActiveWorkoutContextValue {
  const ctx = useContext(ActiveWorkoutContext);
  if (!ctx) throw new Error('useActiveWorkout must be used within ActiveWorkoutProvider');
  return ctx;
}
