import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { db } from '../db/database';
import { useActiveWorkout } from '../contexts/ActiveWorkoutContext';
import { formatDateTimeShort, formatDuration, formatSeconds } from '../utils/calculations';
import { useAppContext } from '../contexts/AppContext';
import { DEFAULT_LIBRARY_EXERCISES } from '../db/defaultData';
import type { Exercise, LibraryExercise, WorkoutDay, WorkoutPlan } from '../types';
import { notifyPlanCycleCompleted } from '../utils/notifications';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { Modal } from '../components/common/Modal';

function parseDateInput(value?: string): Date | null {
  if (!value) return null;
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return null;
  const parsed = new Date(year, month - 1, day);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

function toDateOnly(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function formatDateLabel(value: string): string {
  const parsed = parseDateInput(value);
  if (!parsed) return value;
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    weekday: 'long',
  }).format(parsed);
}

export function WorkoutRunnerPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { planId, dayId } = useParams();
  const { showToast } = useAppContext();

  const [plan, setPlan] = useState<WorkoutPlan | null>(null);
  const [day, setDay] = useState<WorkoutDay | null>(null);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentLoadInput, setCurrentLoadInput] = useState('');
  const [finishPendingCount, setFinishPendingCount] = useState(0);
  const [isFinishConfirmOpen, setFinishConfirmOpen] = useState(false);
  const [alreadyDoneToday, setAlreadyDoneToday] = useState(false);
  const [isRepeatWorkoutConfirmOpen, setRepeatWorkoutConfirmOpen] = useState(false);
  const [isChecklistOpen, setChecklistOpen] = useState(false);
  const [isExerciseImageOpen, setExerciseImageOpen] = useState(false);
  const [isReplaceExerciseOpen, setReplaceExerciseOpen] = useState(false);
  const [isReplacingExercise, setReplacingExercise] = useState(false);
  const [replaceExerciseSearch, setReplaceExerciseSearch] = useState('');
  const [replaceExerciseScope, setReplaceExerciseScope] = useState<'today' | 'definitive'>('today');
  const [libraryExercises, setLibraryExercises] = useState<LibraryExercise[]>([]);

  const {
    activeWorkout,
    currentExercise,
    nextExercise,
    checklist,
    summary,
    socialShareSummary,
    isCurrentExerciseTimed,
    currentExerciseElapsedSeconds,
    hydrateSession,
    startWorkout,
    completeSet,
    undoLastSet,
    markCurrentAsPending,
    selectExerciseById,
    goToNextExercise,
    goPrevExercise,
    skipRest,
    pauseRest,
    resumeRest,
    adjustRest,
    restartRest,
    startRestManually,
    updateCurrentLoad,
    startTimedExercise,
    pauseTimedExercise,
    resumeTimedExercise,
    restartTimedExercise,
    finishTimedExercise,
    replaceCurrentExercise,
    finishWorkout,
    clearVisualAlert,
    resetSession,
  } = useActiveWorkout();

  useEffect(() => {
    async function load() {
      if (!planId || !dayId) return;
      const [planData, dayData, exData] = await Promise.all([
        db.plans.get(Number(planId)),
        db.days.get(Number(dayId)),
        db.exercises.where('dayId').equals(Number(dayId)).toArray(),
      ]);

      if (!planData || !dayData) {
        setLoading(false);
        return;
      }

      const ordered = exData.sort((a, b) => a.order - b.order);
      setPlan(planData);
      setDay(dayData);
      setExercises(ordered);
      hydrateSession(planData, dayData, ordered);
      setLoading(false);
    }

    load();
  }, [dayId, hydrateSession, planId]);

  useEffect(() => {
    if (!currentExercise) return;
    setCurrentLoadInput(currentExercise.load ?? '');
  }, [currentExercise?.id]);

  useEffect(() => {
    async function loadLibraryExercises() {
      let data = await db.library.orderBy('name').toArray();

      // Garante base inicial para a troca durante treino, mesmo sem passar pela tela Biblioteca.
      if (!data.length) {
        await db.library.bulkAdd(DEFAULT_LIBRARY_EXERCISES);
        data = await db.library.orderBy('name').toArray();
      }

      setLibraryExercises(data);
    }

    void loadLibraryExercises();
  }, []);

  const completedExercisesCount = useMemo(() => {
    return checklist.filter((item) => item.status === 'completed').length;
  }, [checklist]);

  const isRestControlActive = activeWorkout?.phase === 'resting';
  const isFloatingControlVisible = isCurrentExerciseTimed || isRestControlActive;
  const filteredLibraryExercises = useMemo(() => {
    const query = replaceExerciseSearch.trim().toLowerCase();
    if (!query) return libraryExercises;
    return libraryExercises.filter((item) => {
      const text = `${item.name} ${item.muscleGroup} ${item.type}`.toLowerCase();
      return text.includes(query);
    });
  }, [libraryExercises, replaceExerciseSearch]);
  const completedScheduledDate = useMemo(() => {
    const value = new URLSearchParams(location.search).get('missedDate');
    if (!value) return undefined;
    return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
  }, [location.search]);

  useEffect(() => {
    async function checkIfAlreadyDoneToday() {
      if (!plan?.id || !day?.id) {
        setAlreadyDoneToday(false);
        return;
      }

      const todayStart = toDateOnly(new Date()).getTime();
      const tomorrowStart = todayStart + 24 * 60 * 60 * 1000;

      const sameDayHistory = await db.history
        .where('dayId')
        .equals(day.id)
        .and((item) => item.planId === plan.id)
        .toArray();

      const hasDoneToday = sameDayHistory.some((item) => {
        const doneAt = new Date(item.date).getTime();
        return doneAt >= todayStart && doneAt < tomorrowStart;
      });

      setAlreadyDoneToday(hasDoneToday);
    }

    void checkIfAlreadyDoneToday();
  }, [day?.id, plan?.id]);

  function handleStartWorkoutClick() {
    if (alreadyDoneToday) {
      setRepeatWorkoutConfirmOpen(true);
      return;
    }

    void startWorkout();
  }

  async function confirmAndFinishWorkout() {
    if (!plan) return;

    const history = await finishWorkout({ completedScheduledDate });
    if (!history) return;

    const cycleEndDate = parseDateInput(plan.cycleEndDate);
    const shouldNotifyCycleEnd =
      !!cycleEndDate &&
      !plan.cycleCompletedNotifiedAt &&
      toDateOnly(new Date()) >= toDateOnly(cycleEndDate);

    if (shouldNotifyCycleEnd && plan.id) {
      const notifiedAt = new Date().toISOString();
      await db.plans.update(plan.id, {
        cycleCompletedNotifiedAt: notifiedAt,
        updatedAt: notifiedAt,
      });

      notifyPlanCycleCompleted(plan.name, formatDateLabel(plan.cycleEndDate!));
      showToast('Ciclo da ficha finalizado. Defina um novo periodo.', 'info');
      setPlan((prev) => (prev ? { ...prev, cycleCompletedNotifiedAt: notifiedAt } : prev));
    }
  }

  async function handleFinishWorkout() {
    const pendingCount = checklist.filter((item) => item.status === 'pending' || item.status === 'skipped').length;
    if (pendingCount > 0) {
      setFinishPendingCount(pendingCount);
      setFinishConfirmOpen(true);
      return;
    }

    await confirmAndFinishWorkout();
  }

  async function handleShareSummary() {
    if (!socialShareSummary) return;

    const durationLabel = formatDuration(activeWorkout?.elapsedSeconds ?? 0);
    const objectiveLabel = (plan?.goal?.trim() || 'Forca e hipertrofia').toUpperCase();
    const focusLabel = (day?.name || 'Treino').toUpperCase();

    const exerciseRows = exercises.slice(0, 6).map((exercise, index) => ({
      order: index + 1,
      name: exercise.name.toUpperCase(),
      prescription: `${exercise.sets}x${exercise.reps}`,
    }));

    const dataUrl = createShareImageDataUrl({
      title: socialShareSummary.title,
      subtitle: socialShareSummary.subtitle,
      completedExercises: socialShareSummary.completedExercises,
      calories: socialShareSummary.estimatedCalories,
      phrase: socialShareSummary.phrase,
      date: socialShareSummary.dateLabel,
      durationLabel,
      objectiveLabel,
      focusLabel,
      exerciseRows,
    });

    if (!dataUrl) {
      showToast('Nao foi possivel gerar a arte', 'error');
      return;
    }

    if (Capacitor.isNativePlatform()) {
      const base64Data = dataUrl.split(',')[1];
      const fileName = `treino-${Date.now()}.png`;
      await Filesystem.writeFile({
        path: fileName,
        data: base64Data,
        directory: Directory.Documents,
      });
      const uri = await Filesystem.getUri({ path: fileName, directory: Directory.Documents });
      await Share.share({
        title: 'Resumo do treino',
        text: 'Confira meu treino de hoje no Gym Flow',
        url: uri.uri,
        dialogTitle: 'Compartilhar arte do treino',
      });
      return;
    }

    const blob = dataUrlToBlob(dataUrl);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `treino-${new Date().toISOString().slice(0, 10)}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  if (loading) return <div className="page">Carregando treino...</div>;
  if (!plan || !day) return <div className="page">Treino não encontrado.</div>;
  if (!exercises.length || !activeWorkout) {
    return (
      <div className="page">
        <div className="card">
          <h2>Este dia ainda não tem exercícios</h2>
          <button className="btn btn--primary" onClick={() => navigate('/fichas')}>Adicionar exercícios</button>
        </div>
      </div>
    );
  }

  return (
    <div className={`workout-screen ${isFloatingControlVisible ? 'workout-screen--timed-control-active' : ''}`}>
      <header className="workout-top">
        <button className="icon-btn" onClick={() => navigate(-1)} aria-label="Voltar">←</button>
        <div>
          <div className="workout-plan-name">{plan.name}</div>
          <div className="workout-day-name">{day.name}</div>
        </div>
        <button className="btn btn--ghost small" onClick={() => navigate('/')}>Minimizar</button>
      </header>

      {activeWorkout.phase === 'idle' && (
        <section className="workout-start-card">
          <h1>Iniciar treino de hoje</h1>
          <p>{exercises.length} exercícios programados</p>
          {alreadyDoneToday && (
            <p className="muted">Este treino já foi realizado hoje. Você pode iniciar novamente se quiser.</p>
          )}
          <button className="btn btn--hero" onClick={handleStartWorkoutClick}>Iniciar treino</button>
        </section>
      )}

      {activeWorkout.phase !== 'idle' && currentExercise && (
        <>
          <section className="card workout-checklist-card">
            <div className="section-head">
              <h2>Checklist do treino</h2>
              <div className="workout-checklist-card__head-actions">
                <span className="badge">{completedExercisesCount}/{checklist.length}</span>
                <button
                  className="icon-btn workout-checklist-toggle"
                  type="button"
                  onClick={() => setChecklistOpen((prev) => !prev)}
                  aria-expanded={isChecklistOpen}
                  aria-label={isChecklistOpen ? 'Recolher checklist' : 'Expandir checklist'}
                  title={isChecklistOpen ? 'Recolher checklist' : 'Expandir checklist'}
                >
                  <span aria-hidden="true">{isChecklistOpen ? '▲' : '▼'}</span>
                </button>
              </div>
            </div>
            {isChecklistOpen && (
              <div className="workout-checklist">
                {checklist.map((item) => (
                  <button
                    key={item.exerciseId}
                    className={`checklist-item ${statusClass(item.status)}`}
                    onClick={() => selectExerciseById(item.exerciseId)}
                  >
                    <div className="checklist-item__title">{item.order}. {item.exerciseName}</div>
                    <div className="checklist-item__meta">
                      <span>{statusLabel(item.status)}</span>
                      <span>{item.completedSets}/{item.totalSets} séries</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="exercise-main-card">
            <div className="exercise-main-card__top exercise-main-card__top--split">
              <div className="exercise-media-panel exercise-media-panel--left">
                {currentExercise.media?.type === 'image' && (
                  <button
                    type="button"
                    className="exercise-media-btn"
                    onClick={() => setExerciseImageOpen(true)}
                    aria-label="Ampliar imagem do exercício"
                  >
                    <img src={currentExercise.media.dataUrl} alt={currentExercise.name} className="exercise-media" />
                  </button>
                )}
                {currentExercise.media?.type === 'video' && (
                  <video src={currentExercise.media.dataUrl} className="exercise-media" controls muted playsInline />
                )}
                {!currentExercise.media && (
                  <div className="exercise-media-placeholder">Sem imagem do exercício cadastrada.</div>
                )}
                <button
                  className="btn btn--secondary small exercise-media-panel__replace-btn"
                  type="button"
                  onClick={() => {
                    setReplaceExerciseScope('today');
                    setReplaceExerciseSearch('');
                    setReplaceExerciseOpen(true);
                  }}
                >
                  Trocar exercício
                </button>
              </div>

              <div className="exercise-main-card__header exercise-main-card__header--side">
                <div>
                  <div className="tiny-label">Exercício atual</div>
                  <h2>{currentExercise.name}</h2>
                </div>
                <div className="exercise-stats-grid exercise-stats-grid--inline">
                  <div className="metric"><span>Série</span><strong>{activeWorkout.currentSetIndex + 1}/{currentExercise.sets}</strong></div>
                  <div className="metric"><span>Reps</span><strong>{currentExercise.reps}</strong></div>
                  <div className="metric"><span>Descanso</span><strong>{currentExercise.restSeconds}s</strong></div>
                  <div className="metric"><span>Exercicio(t)</span><strong>{formatSeconds(currentExerciseElapsedSeconds)}</strong></div>
                </div>
                <div className="exercise-progress">{completedExercisesCount + 1}/{exercises.length}</div>
              </div>
            </div>

            <div className="exercise-main-card__content">
              {currentExercise.notes && <div className="exercise-notes">{currentExercise.notes}</div>}

              <div className="exercise-panel exercise-load-actions mt-sm">
                <div className="exercise-panel__title">Carga atual ({currentExercise.load || 'sem carga'})</div>
                <label className="field">
                Digite a carga
                <div className="exercise-load-actions__inline">
                  <input
                    value={currentLoadInput}
                    onChange={(e) => setCurrentLoadInput(e.target.value)}
                    onBlur={() => updateCurrentLoad(currentLoadInput)}
                    placeholder="Ex: 45 kg"
                  />
                </div>
                </label>

                <div className="exercise-load-actions__buttons-inline">
                  {!isCurrentExerciseTimed && (
                    <button className="btn btn--primary exercise-load-actions__complete" onClick={() => completeSet(currentExercise.reps, currentLoadInput)}>
                      Concluir série
                    </button>
                  )}

                  <button className="btn btn--ghost exercise-load-actions__undo" onClick={undoLastSet}>
                    Desfazer última série
                  </button>
                </div>
              </div>

              <div className="exercise-panel mt-sm">
                <div className="row-actions exercise-navigation-actions exercise-navigation-actions--compact">
                <button className="btn btn--secondary" onClick={startRestManually}>Iniciar descanso</button>
                  <button className="btn btn--secondary" onClick={markCurrentAsPending}>Pendente</button>
                <button className="btn btn--secondary" onClick={goPrevExercise}>Exercício anterior</button>
                <button className="btn btn--secondary" onClick={goToNextExercise}>Próximo exercício</button>
                </div>
              </div>
            </div>
          </section>

          {(activeWorkout.phase === 'resting' || isCurrentExerciseTimed) && (
            <section className="workout-fixed-timer-zone workout-fixed-timer-zone--bottom">
              {activeWorkout.phase === 'resting' && (
                <div className="control-dock control-dock--rest">
                  <div className="control-dock__head">
                    <div className="control-dock__title-group">
                      <span className="control-dock__kicker">Modo ativo</span>
                      <strong className="control-dock__title">Descanso</strong>
                    </div>
                    <span className={`control-dock__status ${activeWorkout.isRestPaused ? 'is-paused' : 'is-running'}`}>
                      {activeWorkout.isRestPaused ? 'Pausado' : 'Contando'}
                    </span>
                  </div>

                  <div className={`control-dock__timer ${activeWorkout.restTimeRemaining <= 10 ? 'rest-timer--danger' : ''}`}>
                    {formatSeconds(activeWorkout.restTimeRemaining)}
                  </div>

                  <div className="control-dock__actions control-dock__actions--rest">
                    {activeWorkout.isRestPaused ? (
                      <button className="btn btn--primary" onClick={resumeRest}>Continuar</button>
                    ) : (
                      <button className="btn btn--secondary" onClick={pauseRest}>Pausar</button>
                    )}
                    <button className="btn btn--secondary" onClick={skipRest}>Pular</button>
                    <button className="btn btn--secondary" onClick={() => adjustRest(15)}>+15s</button>
                    <button className="btn btn--secondary" onClick={() => adjustRest(-15)}>-15s</button>
                    <button className="btn btn--ghost" onClick={restartRest}>Reiniciar</button>
                  </div>
                </div>
              )}

              {isCurrentExerciseTimed && activeWorkout.phase !== 'resting' && (
                <div className="control-dock control-dock--timed">
                  <div className="control-dock__head">
                    <div className="control-dock__title-group">
                      <span className="control-dock__kicker">Controle</span>
                      <strong className="control-dock__title">{currentExercise.name}</strong>
                    </div>
                    <div className="control-dock__head-right">
                      <span className="control-dock__meta">Meta: {currentExercise.executionTimeSeconds}s</span>
                      {activeWorkout.phase === 'timed_exercising' && (
                        <span className={`control-dock__status ${activeWorkout.isTimedPaused ? 'is-paused' : 'is-running'}`}>
                          {activeWorkout.isTimedPaused ? 'Pausado' : 'Contando'}
                        </span>
                      )}
                    </div>
                  </div>

                  {(activeWorkout.phase === 'prep_countdown' || activeWorkout.phase === 'timed_exercising') && (
                    <div
                      className={`control-dock__timer ${activeWorkout.phase === 'timed_exercising' && activeWorkout.timedRemainingSeconds <= 5 ? 'rest-timer--danger' : ''}`}
                      aria-live="polite"
                    >
                      {activeWorkout.phase === 'prep_countdown'
                        ? `Preparar: ${activeWorkout.prepCountdownRemaining}s`
                        : formatSeconds(Math.max(0, activeWorkout.timedRemainingSeconds))}
                    </div>
                  )}
                  <div className="control-dock__actions control-dock__actions--timed">
                    {activeWorkout.phase !== 'prep_countdown' && activeWorkout.phase !== 'timed_exercising' && (
                      <button className="btn btn--primary" onClick={startTimedExercise}>Iniciar exercício</button>
                    )}
                    {activeWorkout.phase === 'timed_exercising' && (
                      <>
                        {activeWorkout.isTimedPaused ? (
                          <button className="btn btn--primary" onClick={resumeTimedExercise}>Retomar</button>
                        ) : (
                          <button className="btn btn--secondary" onClick={pauseTimedExercise}>Pausar</button>
                        )}
                        <button className="btn btn--secondary" onClick={restartTimedExercise}>Reiniciar contador</button>
                      </>
                    )}
                    <button className="btn btn--ghost" onClick={finishTimedExercise}>Finalizar exercício</button>
                  </div>
                </div>
              )}
            </section>
          )}

          {nextExercise && activeWorkout.phase !== 'workout_done' && (
            <section className="next-exercise-card">
              <div className="tiny-label">Próximo exercício sugerido</div>
              <strong>{nextExercise.name}</strong>
              <div className="muted">{nextExercise.sets}x{nextExercise.reps} • descanso {nextExercise.restSeconds}s</div>
            </section>
          )}

          <section className="session-footer-card">
            <div className="metric-inline">
              <span>Tempo total</span>
              <strong>{formatDuration(activeWorkout.elapsedSeconds)}</strong>
            </div>
            <div className="metric-inline">
              <span>Séries concluídas</span>
              <strong>{activeWorkout.completedSets.length}</strong>
            </div>
            <button className="btn btn--danger session-footer-card__finish-btn" onClick={handleFinishWorkout}>Finalizar treino</button>
          </section>
        </>
      )}

      {activeWorkout.phase === 'workout_done' && (
        <section className="workout-complete-card">
          <h2>Resumo final do treino</h2>
          <p>{plan.name} • {day.name}</p>
          <p>Data: {formatDateTimeShort(new Date().toISOString())}</p>
          <p>Tempo total: {formatDuration(activeWorkout.elapsedSeconds)}</p>
          <p>Exercícios concluídos: {summary?.completedExercises ?? 0}</p>
          <p>Pendentes/não feitos: {(summary?.pendingExercises ?? 0) + (summary?.skippedExercises ?? 0)}</p>
          <p>Gasto calórico estimado: {summary?.estimatedCalories ?? 0} kcal</p>

          {!!summary?.loadChanges?.length && (
            <div className="details-content mt-sm">
              {summary.loadChanges.slice(0, 6).map((change) => (
                <div key={change.exerciseId} className="mini-row">
                  <span>{change.exerciseName}</span>
                  <span>{change.previousLoad || '-'} → {change.currentLoad || '-'} ({change.trend})</span>
                </div>
              ))}
            </div>
          )}

          <div className="row-actions mt-sm">
            <button className="btn btn--primary" onClick={handleShareSummary}>Gerar arte e compartilhar</button>
            <button className="btn btn--secondary" onClick={() => navigate('/historico')}>Ver histórico</button>
            <button
              className="btn btn--secondary"
              onClick={() => {
                resetSession();
                navigate('/');
              }}
            >
              Voltar ao início
            </button>
          </div>
        </section>
      )}

      {activeWorkout.visualAlert && (
        <div className="floating-alert" onClick={clearVisualAlert} role="status">
          {activeWorkout.visualAlert}
        </div>
      )}

      <ConfirmDialog
        isOpen={isFinishConfirmOpen}
        onClose={() => setFinishConfirmOpen(false)}
        onConfirm={() => {
          void confirmAndFinishWorkout();
        }}
        title="Finalizar com pendências?"
        message={`Ainda existem ${finishPendingCount} exercício(s) pendente(s). Deseja finalizar mesmo assim?`}
        confirmLabel="Finalizar mesmo assim"
        cancelLabel="Continuar treino"
        danger
      />

      <ConfirmDialog
        isOpen={isRepeatWorkoutConfirmOpen}
        onClose={() => setRepeatWorkoutConfirmOpen(false)}
        onConfirm={() => {
          void startWorkout();
        }}
        title="Treino já realizado hoje"
        message="Este treino já foi concluído hoje. Deseja iniciar novamente mesmo assim?"
        confirmLabel="Iniciar novamente"
        cancelLabel="Cancelar"
      />

      <Modal
        isOpen={isExerciseImageOpen && currentExercise?.media?.type === 'image'}
        onClose={() => setExerciseImageOpen(false)}
        title={currentExercise?.name}
        size="lg"
      >
        {currentExercise?.media?.type === 'image' && (
          <img
            src={currentExercise.media.dataUrl}
            alt={currentExercise.name}
            className="exercise-media exercise-media--expanded"
          />
        )}
      </Modal>

      <Modal
        isOpen={isReplaceExerciseOpen}
        onClose={() => setReplaceExerciseOpen(false)}
        title="Trocar exercício durante o treino"
        size="md"
      >
        <div className="form-grid">
          <p className="muted">Substitua o exercício atual por outro da biblioteca.</p>

          <label className="field">
            Buscar exercício
            <input
              value={replaceExerciseSearch}
              onChange={(e) => setReplaceExerciseSearch(e.target.value)}
              placeholder="Ex: rosca, remada, esteira"
            />
          </label>

          <fieldset className="field image-library-fieldset">
            <legend>Aplicação da troca</legend>
            <label className="inline-field">
              <input
                type="radio"
                name="replaceExerciseScope"
                checked={replaceExerciseScope === 'today'}
                onChange={() => setReplaceExerciseScope('today')}
              />
              Somente hoje
            </label>
            <label className="inline-field">
              <input
                type="radio"
                name="replaceExerciseScope"
                checked={replaceExerciseScope === 'definitive'}
                onChange={() => setReplaceExerciseScope('definitive')}
              />
              Em definitivo na ficha
            </label>
          </fieldset>

          <div className="exercise-image-library-grid exercise-image-library-grid--scroll">
            {filteredLibraryExercises.slice(0, 80).map((item) => (
              <button
                key={item.id}
                type="button"
                className="exercise-image-card"
                onClick={async () => {
                  if (isReplacingExercise) return;
                  setReplacingExercise(true);
                  try {
                    const success = await replaceCurrentExercise(item, replaceExerciseScope);
                    if (!success) {
                      showToast('Não foi possível trocar o exercício.', 'error');
                      return;
                    }

                    setReplaceExerciseOpen(false);
                    showToast(
                      replaceExerciseScope === 'definitive'
                        ? 'Exercício trocado em definitivo'
                        : 'Exercício trocado somente no treino de hoje',
                      'success'
                    );
                  } catch {
                    showToast('Não foi possível trocar o exercício.', 'error');
                  } finally {
                    setReplacingExercise(false);
                  }
                }}
                disabled={isReplacingExercise}
              >
                <strong>{item.name}</strong>
                <span>{item.muscleGroup} • {item.type}</span>
              </button>
            ))}
            {!filteredLibraryExercises.length && <p className="muted">Nenhum exercício encontrado.</p>}
          </div>
        </div>
      </Modal>
    </div>
  );
}

function statusLabel(status: 'pending' | 'in_progress' | 'completed' | 'skipped'): string {
  if (status === 'completed') return 'Concluido';
  if (status === 'in_progress') return 'Em execucao';
  if (status === 'skipped') return 'Pendente';
  return 'Pendente';
}

function statusClass(status: 'pending' | 'in_progress' | 'completed' | 'skipped'): string {
  if (status === 'completed') return 'checklist-item--completed';
  if (status === 'in_progress') return 'checklist-item--active';
  if (status === 'skipped') return 'checklist-item--pending';
  return '';
}

function createShareImageDataUrl(params: {
  title: string;
  subtitle: string;
  completedExercises: number;
  calories: number;
  phrase: string;
  date: string;
  durationLabel: string;
  objectiveLabel: string;
  focusLabel: string;
  exerciseRows: Array<{ order: number; name: string; prescription: string }>;
}): string {
  try {
    const fallbackRows = [{ order: 1, name: 'TREINO CONCLUIDO', prescription: `${params.completedExercises}x` }];
    const allRows = (params.exerciseRows.length ? params.exerciseRows : fallbackRows).slice(0, 8);

    const listY = 960;
    const rowHeight = 78;
    const rowGap = 10;
    const listPaddingTop = 130;
    const listPaddingBottom = 28;
    const listHeight = listPaddingTop + (allRows.length * (rowHeight + rowGap)) + listPaddingBottom;
    const footerY = listY + listHeight + 42;
    const canvasHeight = Math.max(1920, footerY + 250);

    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = canvasHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    gradient.addColorStop(0, '#03060d');
    gradient.addColorStop(0.42, '#0d1422');
    gradient.addColorStop(1, '#0b1120');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const lime = '#b8f20f';
    const softLime = '#dcff75';
    const white = '#f8fafc';

    ctx.fillStyle = 'rgba(184,242,15,0.16)';
    ctx.beginPath();
    ctx.arc(930, 280, 240, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(120, canvasHeight - 300, 190, 0, Math.PI * 2);
    ctx.fill();

    drawRoundedRect(ctx, 52, 52, 976, canvasHeight - 104, 28);
    ctx.strokeStyle = 'rgba(184,242,15,0.38)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = white;
    ctx.font = '700 114px Space Grotesk, Barlow, sans-serif';
    ctx.fillText('TREINO', 88, 220);
    ctx.fillStyle = lime;
    ctx.fillText('DO DIA', 88, 338);

    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.font = '600 34px Barlow, sans-serif';
    const subtitleBottomY = drawWrappedText(ctx, params.subtitle.toUpperCase(), 88, 410, 900, 40, 2);
    ctx.font = '500 30px Barlow, sans-serif';
    ctx.fillStyle = softLime;
    drawTextWithEllipsis(ctx, `${params.date.toUpperCase()}  •  TREINO`, 88, subtitleBottomY + 38, 900);

    drawRoundedRect(ctx, 88, 460, 904, 176, 22);
    const heroGradient = ctx.createLinearGradient(88, 460, 992, 636);
    heroGradient.addColorStop(0, 'rgba(5,11,22,0.94)');
    heroGradient.addColorStop(0.55, 'rgba(10,20,36,0.92)');
    heroGradient.addColorStop(1, 'rgba(14,30,20,0.92)');
    ctx.fillStyle = heroGradient;
    ctx.fill();
    ctx.strokeStyle = 'rgba(184,242,15,0.85)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = 'rgba(220,255,117,0.9)';
    ctx.font = '700 24px Barlow, sans-serif';
    ctx.fillText('RELATORIO PREMIUM', 124, 508);

    ctx.fillStyle = white;
    ctx.font = '700 72px Space Grotesk, Barlow, sans-serif';
    ctx.fillText('RESULTADO', 124, 578);
    ctx.fillStyle = lime;
    ctx.fillText('DO TREINO', 468, 578);

    ctx.fillStyle = 'rgba(248,250,252,0.88)';
    ctx.font = '600 30px Barlow, sans-serif';
    drawTextWithEllipsis(ctx, `${params.completedExercises} EXERCICIOS CONCLUIDOS  •  ${Math.max(0, Math.round(params.calories))} KCAL`, 124, 620, 820);

    drawRoundedRect(ctx, 88, 680, 282, 230, 20);
    ctx.fillStyle = 'rgba(7,13,24,0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.stroke();

    drawRoundedRect(ctx, 399, 680, 282, 230, 20);
    ctx.fillStyle = 'rgba(7,13,24,0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.stroke();

    drawRoundedRect(ctx, 710, 680, 282, 230, 20);
    ctx.fillStyle = 'rgba(7,13,24,0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.stroke();

    ctx.fillStyle = softLime;
    ctx.font = '600 34px Barlow, sans-serif';
    ctx.fillText('DURACAO', 116, 756);
    ctx.fillText('OBJETIVO', 428, 756);
    ctx.fillText('FOCO', 739, 756);

    ctx.fillStyle = white;
    ctx.font = '700 62px Space Grotesk, Barlow, sans-serif';
    ctx.fillText(params.durationLabel, 116, 842);

    ctx.font = '700 24px Space Grotesk, Barlow, sans-serif';
    drawWrappedText(ctx, params.objectiveLabel, 428, 806, 236, 27, 3);
    ctx.font = '700 24px Space Grotesk, Barlow, sans-serif';
    drawWrappedText(ctx, params.focusLabel, 739, 806, 236, 27, 3);

    ctx.fillStyle = 'rgba(255,255,255,0.84)';
    ctx.font = '500 30px Barlow, sans-serif';
    ctx.fillText(`${params.completedExercises} concluidos`, 116, 892);
    ctx.fillText(`${Math.max(0, Math.round(params.calories))} kcal`, 428, 892);
    ctx.fillText('100% finalizado', 739, 892);

    drawRoundedRect(ctx, 88, listY, 904, listHeight, 22);
    ctx.fillStyle = 'rgba(7,13,24,0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(184,242,15,0.4)';
    ctx.stroke();

    ctx.fillStyle = softLime;
    ctx.font = '700 42px Barlow, sans-serif';
    ctx.fillText('EXERCICIOS', 124, 1034);

    let rowY = 1098;
    allRows.forEach((row) => {
      drawRoundedRect(ctx, 116, rowY - 34, 848, rowHeight, 14);
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.stroke();

      ctx.fillStyle = lime;
      ctx.font = '700 40px Space Grotesk, Barlow, sans-serif';
      ctx.fillText(String(row.order), 138, rowY + 12);

      ctx.fillStyle = white;
      ctx.font = '700 27px Barlow, sans-serif';
      drawWrappedText(ctx, row.name, 198, rowY - 2, 540, 28, 2);

      ctx.fillStyle = softLime;
      ctx.font = '700 34px Space Grotesk, Barlow, sans-serif';
      drawTextWithEllipsis(ctx, row.prescription, 760, rowY + 12, 196);

      rowY += rowHeight + rowGap;
    });

    if (params.exerciseRows.length > allRows.length) {
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.font = '600 24px Barlow, sans-serif';
      ctx.fillText(`+${params.exerciseRows.length - allRows.length} exercicios`, 124, listY + listHeight - 16);
    }

    drawRoundedRect(ctx, 88, footerY, 904, 212, 24);
    const footerGradient = ctx.createLinearGradient(88, footerY, 992, footerY + 212);
    footerGradient.addColorStop(0, 'rgba(7,13,24,0.98)');
    footerGradient.addColorStop(1, 'rgba(12,22,16,0.95)');
    ctx.fillStyle = footerGradient;
    ctx.fill();
    ctx.strokeStyle = 'rgba(184,242,15,0.4)';
    ctx.stroke();

    ctx.fillStyle = lime;
    ctx.font = '700 58px Space Grotesk, Barlow, sans-serif';
    ctx.fillText('GYM FLOW', 124, footerY + 110);
    ctx.fillStyle = white;
    ctx.font = '700 40px Barlow, sans-serif';
    drawTextWithEllipsis(ctx, params.phrase.toUpperCase(), 124, footerY + 172, 840);

    ctx.fillStyle = 'rgba(220,255,117,0.8)';
    ctx.font = '500 24px Barlow, sans-serif';
    ctx.fillText('@gymflow.app  •  treine com consistencia', 124, footerY + 204);

    return canvas.toDataURL('image/png');
  } catch (error) {
    console.error('Erro ao gerar imagem de compartilhamento:', error);
    return '';
  }
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, data] = dataUrl.split(',');
  const mimeMatch = header.match(/data:(.*?);base64/);
  const mime = mimeMatch?.[1] ?? 'image/png';
  const binary = atob(data);
  const array = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    array[i] = binary.charCodeAt(i);
  }
  return new Blob([array], { type: mime });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawTextWithEllipsis(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
): void {
  if (ctx.measureText(text).width <= maxWidth) {
    ctx.fillText(text, x, y);
    return;
  }

  let trimmed = text;
  while (trimmed.length > 0 && ctx.measureText(`${trimmed}...`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }

  ctx.fillText(`${trimmed}...`, x, y);
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
): number {
  const words = text.split(' ').filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const testLine = current ? `${current} ${word}` : word;
    if (ctx.measureText(testLine).width <= maxWidth) {
      current = testLine;
      continue;
    }

    if (current) lines.push(current);
    current = word;

    if (lines.length === maxLines - 1) {
      break;
    }
  }

  if (lines.length < maxLines && current) {
    lines.push(current);
  }

  if (lines.length > maxLines) {
    lines.length = maxLines;
  }

  if (words.length > 0 && lines.length === maxLines) {
    let last = lines[lines.length - 1];
    while (last.length > 0 && ctx.measureText(`${last}...`).width > maxWidth) {
      last = last.slice(0, -1);
    }
    lines[lines.length - 1] = `${last}...`;
  }

  lines.forEach((line, index) => {
    ctx.fillText(line, x, y + (index * lineHeight));
  });

  return y + ((Math.max(lines.length, 1) - 1) * lineHeight);
}
