import { useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { formatDuration, formatSeconds } from '../../utils/calculations';
import { useActiveWorkout } from '../../contexts/ActiveWorkoutContext';
import { useAppContext } from '../../contexts/AppContext';
import { ConfirmDialog } from '../common/ConfirmDialog';

export function ActiveWorkoutFloatingCard() {
  const navigate = useNavigate();
  const { showToast } = useAppContext();
  const [isExitConfirmOpen, setExitConfirmOpen] = useState(false);
  const {
    hasActiveWorkout,
    activeWorkout,
    activePlan,
    currentExercise,
    isCurrentExerciseTimed,
    resetSession,
  } = useActiveWorkout();

  if (!hasActiveWorkout || !activeWorkout || !activePlan) return null;

  const statusLabel =
    activeWorkout.phase === 'resting'
      ? 'Descansando'
      : activeWorkout.phase === 'prep_countdown'
      ? 'Preparando'
      : activeWorkout.phase === 'timed_exercising'
      ? 'Exercicio com tempo'
      : activeWorkout.phase === 'paused'
      ? 'Pausado'
      : 'Em progresso';

  function handleExit() {
    setExitConfirmOpen(false);
    resetSession();
    showToast('Treino descartado', 'info');
    navigate('/');
  }

  return (
    <div className="active-workout-card">
      <button
        className="active-workout-card__main"
        onClick={() => navigate(`/executar/${activeWorkout.planId}/${activeWorkout.dayId}`)}
        aria-label="Voltar para treino em andamento"
      >
        <div className="active-workout-card__title">{activePlan.name}</div>
        <div className="active-workout-card__exercise">{currentExercise?.name ?? 'Exercicio atual'}</div>
        <div className="active-workout-card__meta">
          <span>Tempo: {formatDuration(activeWorkout.elapsedSeconds)}</span>
          {activeWorkout.phase === 'resting' && <span>Descanso: {formatSeconds(activeWorkout.restTimeRemaining)}</span>}
          {isCurrentExerciseTimed && activeWorkout.phase === 'timed_exercising' && (
            <span>Timer: {formatSeconds(activeWorkout.timedRemainingSeconds)}</span>
          )}
        </div>
        <div className="active-workout-card__status">Status: {statusLabel} • Toque para voltar</div>
      </button>
      <button
        className="active-workout-card__exit"
        onClick={() => setExitConfirmOpen(true)}
        aria-label="Sair do treino"
        title="Descartar treino"
      >
        ✕
      </button>

      <ConfirmDialog
        isOpen={isExitConfirmOpen}
        onClose={() => setExitConfirmOpen(false)}
        onConfirm={handleExit}
        title="Descartar treino"
        message="Tem certeza que deseja sair deste treino? O progresso não salvo será perdido."
        confirmLabel="Descartar"
        cancelLabel="Continuar treino"
        danger
      />
    </div>
  );
}
