import type {
  BodyMeasurement,
  ExerciseType,
  MuscleGroup,
  UserProfile,
  WorkoutHistory,
} from '../types';

type ObjectiveProfile = 'hypertrophy' | 'fat_loss' | 'strength' | 'conditioning' | 'balanced';
type TrainingLevel = 'beginner' | 'intermediate' | 'advanced';

export interface WorkoutSlotInput {
  weekDay: number;
  durationMinutes: number;
}

export interface GenerateWorkoutInput {
  planName: string;
  objective: string;
  cycleWeeks: number;
  slots: WorkoutSlotInput[];
  profile?: UserProfile;
  latestMeasurement?: BodyMeasurement;
  history: WorkoutHistory[];
}

export interface GeneratedExercise {
  name: string;
  muscleGroup: MuscleGroup;
  type: ExerciseType;
  sets: number;
  reps: string;
  load: string;
  restSeconds: number;
  executionTimeSeconds?: number;
  notes?: string;
}

export interface GeneratedDay {
  name: string;
  weekDays: number[];
  scheduledTime?: string;
  notes?: string;
  exercises: GeneratedExercise[];
}

export interface GeneratedWorkoutPlan {
  name: string;
  goal: string;
  notes: string;
  cycleWeeks: number;
  days: GeneratedDay[];
}

interface ExerciseTemplate {
  name: string;
  muscleGroup: MuscleGroup;
  type: ExerciseType;
  executionTimeSeconds?: number;
}

const POOL = {
  warmup: [
    { name: 'Bicicleta', muscleGroup: 'full_body', type: 'warmup', executionTimeSeconds: 300 },
    { name: 'Esteira', muscleGroup: 'full_body', type: 'warmup', executionTimeSeconds: 300 },
    { name: 'Polichinelo', muscleGroup: 'full_body', type: 'warmup', executionTimeSeconds: 180 },
  ] as ExerciseTemplate[],
  push: [
    { name: 'Supino Inclinado', muscleGroup: 'chest', type: 'strength' },
    { name: 'Supino máquina ou halter', muscleGroup: 'chest', type: 'strength' },
    { name: 'Desenvolvimento de ombro sentado com halter', muscleGroup: 'shoulders', type: 'strength' },
    { name: 'Triceps polia corda', muscleGroup: 'triceps', type: 'strength' },
    { name: 'Triceps polia com Barra', muscleGroup: 'triceps', type: 'strength' },
  ] as ExerciseTemplate[],
  pull: [
    { name: 'Puxada Alta frente', muscleGroup: 'back', type: 'strength' },
    { name: 'Pulley Frontal', muscleGroup: 'back', type: 'strength' },
    { name: 'Remada baixa máquina', muscleGroup: 'back', type: 'strength' },
    { name: 'Remada unilateral', muscleGroup: 'back', type: 'strength' },
    { name: 'Rosca direta com barra W', muscleGroup: 'biceps', type: 'strength' },
    { name: 'Rosca com halters', muscleGroup: 'biceps', type: 'strength' },
  ] as ExerciseTemplate[],
  legs: [
    { name: 'Agachamento Livre', muscleGroup: 'quadriceps', type: 'strength' },
    { name: 'Leg Press', muscleGroup: 'quadriceps', type: 'strength' },
    { name: 'Cadeira Extensora', muscleGroup: 'quadriceps', type: 'strength' },
    { name: 'Mesa Flexora', muscleGroup: 'hamstrings', type: 'strength' },
    { name: 'Stiff', muscleGroup: 'hamstrings', type: 'strength' },
    { name: 'Panturrilha em pé', muscleGroup: 'calves', type: 'strength' },
    { name: 'Elevação de quadril na máquina', muscleGroup: 'glutes', type: 'strength' },
  ] as ExerciseTemplate[],
  core: [
    { name: 'Prancha', muscleGroup: 'core', type: 'strength', executionTimeSeconds: 45 },
    { name: 'Prancha lateral', muscleGroup: 'core', type: 'strength', executionTimeSeconds: 35 },
    { name: 'Abdominal infra', muscleGroup: 'core', type: 'strength' },
  ] as ExerciseTemplate[],
  cardio: [
    { name: 'Esteira', muscleGroup: 'full_body', type: 'running', executionTimeSeconds: 900 },
    { name: 'Bicicleta', muscleGroup: 'full_body', type: 'cardio', executionTimeSeconds: 900 },
  ] as ExerciseTemplate[],
};

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function detectObjectiveProfile(goal: string): ObjectiveProfile {
  const normalized = normalizeText(goal);
  if (/emagrec|perda|defin|secar|cut/.test(normalized)) return 'fat_loss';
  if (/forca|forca maxima|power/.test(normalized)) return 'strength';
  if (/cardio|resistencia|condicionamento|corrida/.test(normalized)) return 'conditioning';
  if (/hipertrof|massa|ganho/.test(normalized)) return 'hypertrophy';
  return 'balanced';
}

function detectTrainingLevel(historyCount: number): TrainingLevel {
  if (historyCount < 12) return 'beginner';
  if (historyCount < 50) return 'intermediate';
  return 'advanced';
}

function getPrescription(level: TrainingLevel, objective: ObjectiveProfile): { sets: number; reps: string; rest: number } {
  if (objective === 'strength') {
    if (level === 'advanced') return { sets: 5, reps: '4-6', rest: 120 };
    if (level === 'intermediate') return { sets: 4, reps: '5-8', rest: 105 };
    return { sets: 3, reps: '6-8', rest: 90 };
  }

  if (objective === 'hypertrophy') {
    if (level === 'advanced') return { sets: 4, reps: '8-12', rest: 80 };
    if (level === 'intermediate') return { sets: 4, reps: '10-12', rest: 75 };
    return { sets: 3, reps: '10-12', rest: 70 };
  }

  if (objective === 'fat_loss' || objective === 'conditioning') {
    if (level === 'advanced') return { sets: 4, reps: '12-15', rest: 45 };
    if (level === 'intermediate') return { sets: 3, reps: '12-15', rest: 40 };
    return { sets: 3, reps: '10-14', rest: 35 };
  }

  return { sets: 3, reps: '8-12', rest: 60 };
}

function estimateInitialLoad(profile?: UserProfile, latestMeasurement?: BodyMeasurement): string {
  const objective = normalizeText(profile?.goal ?? '');
  const bodyWeight = latestMeasurement?.weight;
  if (!bodyWeight) {
    if (/forca|hipertrof|massa/.test(objective)) return '20 kg';
    return 'leve';
  }

  if (/forca/.test(objective)) return `${Math.round(bodyWeight * 0.45)} kg`;
  if (/hipertrof|massa/.test(objective)) return `${Math.round(bodyWeight * 0.35)} kg`;
  return `${Math.round(bodyWeight * 0.2)} kg`;
}

function uniquePick(pool: ExerciseTemplate[], count: number): ExerciseTemplate[] {
  const copy = [...pool];
  const selected: ExerciseTemplate[] = [];

  while (copy.length && selected.length < count) {
    const idx = Math.floor(Math.random() * copy.length);
    selected.push(copy[idx]);
    copy.splice(idx, 1);
  }

  return selected;
}

function toExercise(template: ExerciseTemplate, preset: { sets: number; reps: string; rest: number }, baseLoad: string): GeneratedExercise {
  const isTimed = typeof template.executionTimeSeconds === 'number' && template.executionTimeSeconds > 0;
  return {
    name: template.name,
    muscleGroup: template.muscleGroup,
    type: template.type,
    sets: isTimed ? 1 : preset.sets,
    reps: isTimed ? `${template.executionTimeSeconds}s` : preset.reps,
    load: template.type === 'strength' ? baseLoad : '',
    restSeconds: isTimed ? Math.max(30, Math.floor(preset.rest * 0.6)) : preset.rest,
    executionTimeSeconds: template.executionTimeSeconds,
  };
}

function estimateExerciseMinutes(exercise: GeneratedExercise): number {
  if (exercise.executionTimeSeconds && exercise.executionTimeSeconds > 0) {
    const work = Math.ceil(exercise.executionTimeSeconds / 60);
    const rest = Math.ceil((exercise.restSeconds * Math.max(exercise.sets - 1, 0)) / 60);
    return Math.max(2, work + rest);
  }

  const repsCenter = (() => {
    const rangeMatch = exercise.reps.match(/(\d+)\s*-\s*(\d+)/);
    if (rangeMatch) {
      const min = Number(rangeMatch[1]);
      const max = Number(rangeMatch[2]);
      return Math.max(6, Math.min(20, Math.round((min + max) / 2)));
    }
    const single = Number(exercise.reps.replace(/[^0-9]/g, ''));
    if (!Number.isNaN(single) && single > 0) return Math.max(6, Math.min(20, single));
    return 10;
  })();

  const avgSetSeconds = Math.round(repsCenter * 4.2 + 28);
  const workSeconds = avgSetSeconds * exercise.sets;
  const restSeconds = exercise.restSeconds * Math.max(exercise.sets - 1, 0);
  return Math.max(2, Math.ceil((workSeconds + restSeconds) / 60));
}

function fitExercisesByDuration(exercises: GeneratedExercise[], durationMinutes: number): GeneratedExercise[] {
  const safeDuration = Math.max(30, Math.min(durationMinutes, 180));
  const targetMin = Math.round(safeDuration * 0.85);
  const targetMax = Math.round(safeDuration * 1.05);

  let selected = [...exercises];
  let total = selected.reduce((acc, item) => acc + estimateExerciseMinutes(item), 0);

  while (total > targetMax && selected.length > 4) {
    selected.pop();
    total = selected.reduce((acc, item) => acc + estimateExerciseMinutes(item), 0);
  }

  while (total < targetMin && selected.length < exercises.length) {
    selected = exercises.slice(0, selected.length + 1);
    total = selected.reduce((acc, item) => acc + estimateExerciseMinutes(item), 0);
  }

  return selected;
}

function buildTemplatesForDay(slotIndex: number, totalSlots: number, objective: ObjectiveProfile): ExerciseTemplate[] {
  if (totalSlots <= 1) {
    return [
      ...uniquePick(POOL.warmup, 1),
      ...uniquePick(POOL.legs, 2),
      ...uniquePick(POOL.push, 2),
      ...uniquePick(POOL.pull, 2),
      ...uniquePick(POOL.core, 1),
      ...(objective === 'fat_loss' || objective === 'conditioning' ? uniquePick(POOL.cardio, 1) : []),
    ];
  }

  if (totalSlots === 2) {
    if (slotIndex === 0) {
      return [...uniquePick(POOL.warmup, 1), ...uniquePick(POOL.push, 3), ...uniquePick(POOL.pull, 2), ...uniquePick(POOL.core, 1)];
    }
    return [...uniquePick(POOL.warmup, 1), ...uniquePick(POOL.legs, 5), ...uniquePick(POOL.core, 1), ...(objective !== 'strength' ? uniquePick(POOL.cardio, 1) : [])];
  }

  if (totalSlots === 3) {
    if (slotIndex === 0) return [...uniquePick(POOL.warmup, 1), ...uniquePick(POOL.push, 4), ...uniquePick(POOL.core, 1)];
    if (slotIndex === 1) return [...uniquePick(POOL.warmup, 1), ...uniquePick(POOL.pull, 4), ...uniquePick(POOL.core, 1)];
    return [...uniquePick(POOL.warmup, 1), ...uniquePick(POOL.legs, 5), ...uniquePick(POOL.core, 1)];
  }

  const rotation = slotIndex % 4;
  if (rotation === 0) return [...uniquePick(POOL.warmup, 1), ...uniquePick(POOL.push, 4), ...uniquePick(POOL.core, 1)];
  if (rotation === 1) return [...uniquePick(POOL.warmup, 1), ...uniquePick(POOL.pull, 4), ...uniquePick(POOL.core, 1)];
  if (rotation === 2) return [...uniquePick(POOL.warmup, 1), ...uniquePick(POOL.legs, 5), ...uniquePick(POOL.core, 1)];
  return [...uniquePick(POOL.warmup, 1), ...uniquePick(POOL.cardio, 1), ...uniquePick(POOL.core, 2), ...uniquePick(POOL.legs, 2)];
}

export function generateWorkoutPlanWithAI(input: GenerateWorkoutInput): GeneratedWorkoutPlan {
  const slots = [...input.slots].sort((a, b) => a.weekDay - b.weekDay);
  const objectiveProfile = detectObjectiveProfile(input.objective || input.profile?.goal || '');
  const level = detectTrainingLevel(input.history.length);
  const prescription = getPrescription(level, objectiveProfile);
  const baseLoad = estimateInitialLoad(input.profile, input.latestMeasurement);

  const days: GeneratedDay[] = slots.map((slot, index) => {
    const templates = buildTemplatesForDay(index, slots.length, objectiveProfile);
    const letter = String.fromCharCode(65 + index);
    const generatedExercises = templates.map((template) => toExercise(template, prescription, baseLoad));
    const exercises = fitExercisesByDuration(generatedExercises, slot.durationMinutes);

    return {
      name: `Treino ${letter}`,
      weekDays: [slot.weekDay],
      notes: `Gerado automaticamente por IA local gratuita. Nivel: ${level}. Objetivo: ${objectiveProfile}. Duracao alvo: ${slot.durationMinutes} min.`,
      exercises,
    };
  });

  return {
    name: input.planName,
    goal: input.objective || input.profile?.goal || 'Plano gerado automaticamente',
    cycleWeeks: Math.max(1, input.cycleWeeks || 12),
    notes:
      'Plano gerado por agente de IA local (offline e gratuito), considerando histórico, objetivo, medidas e agenda informada. Ajuste conforme necessidade e liberação profissional.',
    days,
  };
}
