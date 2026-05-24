import Dexie, { type EntityTable } from 'dexie';
import type {
  UserProfile,
  WorkoutPlan,
  WorkoutDay,
  Exercise,
  WorkoutHistory,
  BodyMeasurement,
  LibraryExercise,
  AppSettings,
} from '../types';

class GymDatabase extends Dexie {
  profiles!: EntityTable<UserProfile, 'id'>;
  plans!: EntityTable<WorkoutPlan, 'id'>;
  days!: EntityTable<WorkoutDay, 'id'>;
  exercises!: EntityTable<Exercise, 'id'>;
  history!: EntityTable<WorkoutHistory, 'id'>;
  measurements!: EntityTable<BodyMeasurement, 'id'>;
  library!: EntityTable<LibraryExercise, 'id'>;
  settings!: EntityTable<AppSettings, 'id'>;

  constructor() {
    super('GymApp');
    this.version(1).stores({
      profiles: '++id, name',
      plans: '++id, name, active, createdAt',
      days: '++id, planId, order',
      exercises: '++id, dayId, order, muscleGroup, type',
      history: '++id, planId, dayId, date, createdAt',
      measurements: '++id, date, createdAt',
      library: '++id, name, muscleGroup, type',
      settings: '++id',
    });

    this.version(2).stores({
      profiles: '++id, name',
      plans: '++id, name, active, createdAt, cycleEndDate',
      days: '++id, planId, order',
      exercises: '++id, dayId, order, muscleGroup, type',
      history: '++id, planId, dayId, date, createdAt',
      measurements: '++id, date, createdAt',
      library: '++id, name, muscleGroup, type',
      settings: '++id',
    });
  }
}

export const db = new GymDatabase();

export async function getOrCreateSettings(): Promise<AppSettings> {
  let settings = await db.settings.toCollection().first();
  if (!settings) {
    const id = await db.settings.add({
      defaultRestSeconds: 60,
      weightUnit: 'kg',
      measureUnit: 'cm',
      soundEnabled: true,
      vibrationEnabled: true,
      theme: 'dark',
    });
    settings = await db.settings.get(id);
  }
  return settings!;
}

export async function getTodayWorkoutDays(): Promise<{ plan: WorkoutPlan; day: WorkoutDay }[]> {
  const today = new Date().getDay();
  const activePlans = await db.plans.filter((p) => p.active).toArray();
  const results: { plan: WorkoutPlan; day: WorkoutDay }[] = [];

  for (const plan of activePlans) {
    const days = await db.days.where('planId').equals(plan.id!).toArray();
    for (const day of days) {
      if (day.weekDays.includes(today)) {
        results.push({ plan, day });
      }
    }
  }
  return results;
}

export async function getAllActiveWorkoutDays(): Promise<{ plan: WorkoutPlan; day: WorkoutDay }[]> {
  const activePlans = await db.plans.filter((p) => p.active).toArray();
  const results: { plan: WorkoutPlan; day: WorkoutDay }[] = [];

  for (const plan of activePlans) {
    const days = (await db.days.where('planId').equals(plan.id!).toArray()).sort((a, b) => a.order - b.order);
    for (const day of days) {
      results.push({ plan, day });
    }
  }

  return results;
}

export async function getLastWorkout(): Promise<WorkoutHistory | undefined> {
  return db.history.orderBy('date').last();
}

export async function getWorkoutCount(): Promise<number> {
  return db.history.count();
}

export async function getNextScheduledWorkout(): Promise<
  { plan: WorkoutPlan; day: WorkoutDay; weekDay: number; daysAhead: number } | undefined
> {
  const activePlans = await db.plans.filter((p) => p.active).toArray();
  const today = new Date().getDay();

  let closest: { plan: WorkoutPlan; day: WorkoutDay; weekDay: number; daysAhead: number } | undefined;

  for (const plan of activePlans) {
    const planDays = await db.days.where('planId').equals(plan.id!).toArray();
    for (const day of planDays) {
      for (const weekDay of day.weekDays) {
        const daysAhead = (weekDay - today + 7) % 7;
        const candidate = { plan, day, weekDay, daysAhead };
        if (!closest || candidate.daysAhead < closest.daysAhead) {
          closest = candidate;
        }
      }
    }
  }

  return closest;
}

// ---------------------------------------------------------------------------
// Treinos perdidos ignorados (localStorage)
// ---------------------------------------------------------------------------
const DISMISSED_KEY = 'gym.dismissed-missed-workouts';

/** Chave única para um treino perdido (planId + dayId + data ISO da ocorrência). */
export function missedWorkoutKey(planId: number, dayId: number, isoDate: string): string {
  return `${planId}:${dayId}:${isoDate}`;
}

export function getDismissedMissedWorkouts(): Set<string> {
  try {
    const raw = localStorage.getItem(DISMISSED_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

export function dismissMissedWorkout(planId: number, dayId: number, isoDate: string): void {
  const set = getDismissedMissedWorkouts();
  set.add(missedWorkoutKey(planId, dayId, isoDate));
  localStorage.setItem(DISMISSED_KEY, JSON.stringify([...set]));
}

/**
 * Retorna TODAS as ocorrências de treino desde o início do ciclo (ou createdAt)
 * até ontem que não foram realizadas nem dispensadas, em ordem do mais recente
 * ao mais antigo.
 */
export async function getMissedWorkouts(): Promise<
  { plan: WorkoutPlan; day: WorkoutDay; weekDay: number; daysAgo: number; isoDate: string }[]
> {
  const activePlans = await db.plans.filter((p) => p.active).toArray();

  const todayMidnight = new Date();
  todayMidnight.setHours(0, 0, 0, 0);
  const todayTs = todayMidnight.getTime();

  // Histórico completo para cruzamento (filtramos por timestamp no loop)
  const allHistory = await db.history.toArray();
  const dismissed = getDismissedMissedWorkouts();

  const results: { plan: WorkoutPlan; day: WorkoutDay; weekDay: number; daysAgo: number; isoDate: string }[] = [];

  for (const plan of activePlans) {
    const activeFromRaw = plan.cycleStartDate ?? plan.createdAt;
    const activeFromMidnight = new Date(activeFromRaw);
    activeFromMidnight.setHours(0, 0, 0, 0);

    // Limitar retroativamente a 7 dias, respeitando a data de início do ciclo
    const sevenDaysAgo = new Date(todayMidnight);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const startFrom = activeFromMidnight.getTime() > sevenDaysAgo.getTime()
      ? activeFromMidnight
      : sevenDaysAgo;

    const planDays = await db.days.where('planId').equals(plan.id!).toArray();

    // Iterar cada dia do calendário desde o início (máx 7 dias) até ontem
    let cursor = new Date(startFrom);
    while (cursor.getTime() < todayTs) {
      const dow = cursor.getDay();
      const dateTs = cursor.getTime();
      const dateEnd = dateTs + 24 * 60 * 60 * 1000;
      const isoDate = cursor.toISOString().slice(0, 10);
      const daysAgo = Math.round((todayTs - dateTs) / (24 * 60 * 60 * 1000));

      for (const day of planDays) {
        if (!day.weekDays.includes(dow)) continue;
        if (dismissed.has(missedWorkoutKey(plan.id!, day.id!, isoDate))) continue;

        const wasCompleted = allHistory.some(
          (h) =>
            h.planId === plan.id &&
            h.dayId === day.id &&
            (
              (new Date(h.date).getTime() >= dateTs && new Date(h.date).getTime() < dateEnd) ||
              h.completedScheduledDate === isoDate
            )
        );

        if (!wasCompleted) {
          results.push({ plan, day, weekDay: dow, daysAgo, isoDate });
        }
      }

      cursor.setDate(cursor.getDate() + 1);
    }
  }

  // Mais recente primeiro
  results.sort((a, b) => a.daysAgo - b.daysAgo);
  return results;
}
