import { useEffect, useState, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getAllActiveWorkoutDays,
  getNextScheduledWorkout,
  getTodayWorkoutDays,
  getLastWorkout,
  getWorkoutCount,
  getMissedWorkouts,
  dismissMissedWorkout,
} from '../../db/database';
import type { WorkoutPlan, WorkoutDay, WorkoutHistory } from '../../types';
import { WEEKDAY_FULL } from '../../types';
import { formatDuration, formatDate } from '../../utils/calculations';
import { exportAndDownload, importData, parseImportFile } from '../../utils/exportImport';
import { useAppContext } from '../../contexts/AppContext';
import { Modal } from '../../components/common/Modal';

export function Dashboard() {
  const navigate = useNavigate();
  const { showToast } = useAppContext();
  const [todayWorkouts, setTodayWorkouts] = useState<{ plan: WorkoutPlan; day: WorkoutDay }[]>([]);
  const [activeWorkoutDays, setActiveWorkoutDays] = useState<{ plan: WorkoutPlan; day: WorkoutDay }[]>([]);
  const [missedWorkouts, setMissedWorkouts] = useState<{ plan: WorkoutPlan; day: WorkoutDay; weekDay: number; daysAgo: number; isoDate: string }[]>([]);
  const [showAllMissed, setShowAllMissed] = useState(false);
  const [isChooseWorkoutOpen, setChooseWorkoutOpen] = useState(false);
  const [lastWorkout, setLastWorkout] = useState<WorkoutHistory | null>(null);
  const [totalWorkouts, setTotalWorkouts] = useState(0);
  const [nextWorkout, setNextWorkout] = useState<{ plan: WorkoutPlan; day: WorkoutDay; weekDay: number; daysAhead: number } | null>(null);

  useEffect(() => {
    getTodayWorkoutDays().then(setTodayWorkouts);
    getAllActiveWorkoutDays().then(setActiveWorkoutDays);
    getMissedWorkouts().then(setMissedWorkouts);
    getLastWorkout().then((w) => setLastWorkout(w ?? null));
    getWorkoutCount().then(setTotalWorkouts);
    getNextScheduledWorkout().then((w) => setNextWorkout(w ?? null));
  }, []);

  const todayName = WEEKDAY_FULL[new Date().getDay()];

  async function handleExport() {
    try {
      await exportAndDownload();
      showToast('Dados exportados com sucesso!', 'success');
    } catch {
      showToast('Erro ao exportar dados', 'error');
    }
  }

  async function handleImportQuick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const data = await parseImportFile(file);
      await importData(data, 'merge');
      showToast('Importação rápida concluída', 'success');
      window.location.reload();
    } catch {
      showToast('Erro ao importar JSON', 'error');
    } finally {
      event.target.value = '';
    }
  }

  return (
    <div className="page page--dashboard">
      <div className="dashboard-hero">
        <div className="dashboard-hero__date">{todayName}</div>
        <div className="dashboard-hero__greeting">Vamos treinar? 💪</div>

        {todayWorkouts.length > 0 ? (
          <div className="today-workouts">
            {todayWorkouts.map(({ plan, day }) => (
              <button
                key={`${plan.id}-${day.id}`}
                className="btn btn--hero"
                onClick={() => navigate(`/executar/${plan.id}/${day.id}`)}
              >
                🏋️ Iniciar treino de hoje
                <span className="btn__subtitle">{plan.name} — {day.name}</span>
              </button>
            ))}
            <button className="btn btn--secondary" onClick={() => setChooseWorkoutOpen(true)}>
              Escolher outro dia
            </button>
          </div>
        ) : (
          <div className="dashboard-hero__no-workout">
            <p>Nenhum treino programado para hoje</p>
            <button className="btn btn--primary" onClick={() => setChooseWorkoutOpen(true)}>
              Escolher treino
            </button>
          </div>
        )}
      </div>

      <Modal isOpen={isChooseWorkoutOpen} onClose={() => setChooseWorkoutOpen(false)} title="Escolher treino para iniciar" size="md">
        <div className="choose-workout-modal-content">
          {activeWorkoutDays.length > 0 ? (
            <div className="choose-workout-list">
              {activeWorkoutDays.map(({ plan, day }) => (
                <button
                  key={`choose-${plan.id}-${day.id}`}
                  className="choose-workout-card"
                  onClick={() => {
                    setChooseWorkoutOpen(false);
                    navigate(`/executar/${plan.id}/${day.id}`);
                  }}
                >
                  <div className="choose-workout-card__title">{plan.name} — {day.name}</div>
                  <div className="choose-workout-card__desc">
                    {day.weekDays.map((w) => WEEKDAY_FULL[w]).join(', ')}
                    {day.scheduledTime ? ` • ${day.scheduledTime}` : ''}
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <p className="muted">Nenhum treino ativo encontrado. Crie um dia de treino em Fichas.</p>
          )}
          <div className="modal-actions choose-workout-actions">
            <button className="btn btn--secondary" onClick={() => setChooseWorkoutOpen(false)}>Fechar</button>
            <button
              className="btn btn--primary"
              onClick={() => {
                setChooseWorkoutOpen(false);
                navigate('/fichas');
              }}
            >
              Ir para fichas
            </button>
          </div>
        </div>
      </Modal>

      {missedWorkouts.length > 0 && (
        <div className="missed-workouts">
          <div className="section-head">
            <h2>Treinos não realizados</h2>
            <span className="badge badge--warning">{missedWorkouts.length}</span>
          </div>
          <p className="missed-workouts__hint">Você perdeu estes treinos. Quer fazê-los agora?</p>
          {(showAllMissed ? missedWorkouts : missedWorkouts.slice(0, 3)).map(({ plan, day, weekDay, daysAgo, isoDate }) => (
            <div key={`${plan.id}-${day.id}-${isoDate}`} className="missed-workout-row">
              <button
                className="missed-workout-btn"
                onClick={() => navigate(`/executar/${plan.id}/${day.id}?missedDate=${isoDate}`)}
              >
                <span className="missed-workout-btn__day">
                  {WEEKDAY_FULL[weekDay]} · há {daysAgo} dia{daysAgo > 1 ? 's' : ''}
                </span>
                <span className="missed-workout-btn__name">{plan.name} — {day.name}</span>
              </button>
              <button
                className="missed-workout-dismiss"
                aria-label="Ignorar treino"
                onClick={() => {
                  dismissMissedWorkout(plan.id!, day.id!, isoDate);
                  setMissedWorkouts((prev) =>
                    prev.filter((m) => !(m.plan.id === plan.id && m.day.id === day.id && m.isoDate === isoDate))
                  );
                }}
              >
                ✕
              </button>
            </div>
          ))}
          {missedWorkouts.length > 3 && (
            <button
              className="missed-workouts__toggle"
              onClick={() => setShowAllMissed((v) => !v)}
            >
              {showAllMissed
                ? '∧ Mostrar menos'
                : `∨ Ver mais ${missedWorkouts.length - 3} treino${missedWorkouts.length - 3 > 1 ? 's' : ''} em atraso`}
            </button>
          )}
        </div>
      )}

      <div className="stats-row">
        <div className="stat-card">
          <div className="stat-card__value">{totalWorkouts}</div>
          <div className="stat-card__label">Treinos realizados</div>
        </div>
        <div className="stat-card">
          <div className="stat-card__value">
            {nextWorkout ? `${WEEKDAY_FULL[nextWorkout.weekDay]}` : '—'}
          </div>
          <div className="stat-card__label">Próximo treino</div>
        </div>
        <div className="stat-card">
          <div className="stat-card__value">{lastWorkout ? formatDate(lastWorkout.date) : '—'}</div>
          <div className="stat-card__label">Último treino</div>
        </div>
        <div className="stat-card">
          <div className="stat-card__value">{lastWorkout ? formatDuration(lastWorkout.durationSeconds) : '—'}</div>
          <div className="stat-card__label">Duração</div>
        </div>
      </div>

      {nextWorkout && (
        <div className="card">
          <div className="section-head">
            <h2>Próximo treino agendado</h2>
            <span className="badge">{nextWorkout.daysAhead === 0 ? 'Hoje' : `${nextWorkout.daysAhead} dia(s)`}</span>
          </div>
          <div className="card__row">
            <span className="label">Ficha:</span>
            <strong>{nextWorkout.plan.name}</strong>
          </div>
          <div className="card__row">
            <span className="label">Dia:</span>
            <strong>{nextWorkout.day.name}</strong>
          </div>
          <div className="card__row">
            <span className="label">Semana:</span>
            <strong>{WEEKDAY_FULL[nextWorkout.weekDay]}</strong>
          </div>
        </div>
      )}

      <div className="quick-actions">
        <h2 className="section-title">Ações rápidas</h2>
        <div className="quick-actions__grid">
          <button className="quick-action" onClick={() => navigate('/fichas')}>
            <span className="quick-action__icon">📋</span>
            <span>Nova ficha</span>
          </button>
          <button className="quick-action" onClick={() => navigate('/medidas')}>
            <span className="quick-action__icon">📏</span>
            <span>Registrar medida</span>
          </button>
          <button className="quick-action" onClick={() => navigate('/historico')}>
            <span className="quick-action__icon">📈</span>
            <span>Ver histórico</span>
          </button>
          <button className="quick-action" onClick={handleExport}>
            <span className="quick-action__icon">💾</span>
            <span>Exportar dados</span>
          </button>
          <label className="quick-action quick-action--file">
            <span className="quick-action__icon">📥</span>
            <span>Importar dados</span>
            <input type="file" accept="application/json" onChange={handleImportQuick} hidden />
          </label>
          <button className="quick-action" onClick={() => navigate('/perfil')}>
            <span className="quick-action__icon">👤</span>
            <span>Perfil</span>
          </button>
          <button className="quick-action" onClick={() => navigate('/configuracoes')}>
            <span className="quick-action__icon">⚙️</span>
            <span>Configurações</span>
          </button>
        </div>
      </div>

      {lastWorkout && (
        <div className="last-workout-card">
          <h2 className="section-title">Último treino</h2>
          <div className="card">
            <div className="card__row">
              <span className="label">Ficha:</span>
              <strong>{lastWorkout.planName}</strong>
            </div>
            <div className="card__row">
              <span className="label">Dia:</span>
              <strong>{lastWorkout.dayName}</strong>
            </div>
            <div className="card__row">
              <span className="label">Data:</span>
              <strong>{formatDate(lastWorkout.date)}</strong>
            </div>
            <div className="card__row">
              <span className="label">Duração:</span>
              <strong>{formatDuration(lastWorkout.durationSeconds)}</strong>
            </div>
            <div className="card__row">
              <span className="label">Séries concluídas:</span>
              <strong>{lastWorkout.completedSets.length}</strong>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
