export type Gender = 'male' | 'female' | 'other' | 'prefer_not_to_say';
export type ExerciseType = 'strength' | 'cardio' | 'stretching' | 'mobility' | 'functional' | 'running' | 'warmup';
export type MuscleGroup =
  | 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'forearms'
  | 'core' | 'glutes' | 'quadriceps' | 'hamstrings' | 'calves'
  | 'full_body' | 'other';
export type WeightUnit = 'kg' | 'lb';
export type MeasureUnit = 'cm' | 'in';
export type Theme = 'light' | 'dark' | 'system';

export interface UserProfile {
  id?: number;
  name: string;
  gender: Gender;
  birthDate?: string;
  height?: number;
  goal?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkoutPlan {
  id?: number;
  name: string;
  goal?: string;
  active: boolean;
  notes?: string;
  cycleWeeks?: number;
  cycleStartDate?: string;
  cycleEndDate?: string;
  cycleCompletedNotifiedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkoutDay {
  id?: number;
  planId: number;
  name: string;
  weekDays: number[]; // 0=Dom, 1=Seg, 2=Ter, 3=Qua, 4=Qui, 5=Sex, 6=Sab
  scheduledTime?: string;
  order: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExerciseMedia {
  type: 'image' | 'video';
  dataUrl: string;
  name?: string;
}

export interface Exercise {
  id?: number;
  dayId: number;
  name: string;
  muscleGroup: MuscleGroup;
  type: ExerciseType;
  sets: number;
  reps: string;
  load?: string;
  restSeconds: number;
  executionTimeSeconds?: number;
  notes?: string;
  media?: ExerciseMedia;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface CompletedSet {
  exerciseId: number;
  exerciseName: string;
  setNumber: number;
  reps?: string;
  load?: string;
  completedAt: string;
}

export type ExerciseRuntimeStatus = 'pending' | 'in_progress' | 'completed' | 'skipped';

export interface ExerciseRuntimeSnapshot {
  exerciseId: number;
  exerciseName: string;
  order: number;
  status: ExerciseRuntimeStatus;
  totalSets: number;
  completedSets: number;
  plannedReps: string;
  performedReps?: string;
  plannedLoad?: string;
  usedLoad?: string;
  executionTimeSeconds?: number;
  restSeconds: number;
  startedAt?: string;
  completedAt?: string;
  skippedAt?: string;
}

export interface ExerciseLoadChange {
  exerciseId: number;
  exerciseName: string;
  previousLoad?: string;
  currentLoad?: string;
  trend: 'progression' | 'regression' | 'maintenance' | 'changed';
}

export interface WorkoutSummary {
  totalExercises: number;
  completedExercises: number;
  skippedExercises: number;
  pendingExercises: number;
  totalSetsCompleted: number;
  activeTimeSeconds: number;
  totalRestSeconds: number;
  estimatedCalories: number;
  loadChanges: ExerciseLoadChange[];
}

export interface SocialShareSummary {
  title: string;
  subtitle: string;
  completedExercises: number;
  estimatedCalories: number;
  phrase: string;
  dateLabel: string;
}

export interface WorkoutHistory {
  id?: number;
  planId: number;
  planName: string;
  dayId: number;
  dayName: string;
  date: string;
  completedScheduledDate?: string;
  durationSeconds: number;
  completedSets: CompletedSet[];
  exerciseSnapshots?: ExerciseRuntimeSnapshot[];
  skippedExerciseIds?: number[];
  pendingExerciseIds?: number[];
  loadChanges?: ExerciseLoadChange[];
  activeTimeSeconds?: number;
  totalRestSeconds?: number;
  estimatedCalories?: number;
  workoutSummary?: WorkoutSummary;
  notes?: string;
  createdAt: string;
}

export type WorkoutPhase =
  | 'idle'
  | 'exercising'
  | 'resting'
  | 'paused'
  | 'prep_countdown'
  | 'timed_exercising'
  | 'exercise_done'
  | 'workout_done';

export interface ActiveWorkoutExerciseState {
  exerciseId: number;
  status: ExerciseRuntimeStatus;
  completedSets: number;
  load?: string;
  startedAt?: string;
  completedAt?: string;
  skippedAt?: string;
  elapsedExecutionSeconds?: number;
}

export interface ActiveWorkoutState {
  planId: number;
  planName: string;
  dayId: number;
  dayName: string;
  startedAt: string;
  phase: WorkoutPhase;
  currentExerciseIndex: number;
  currentSetIndex: number;
  restTimeRemaining: number;
  isRestPaused: boolean;
  prepCountdownRemaining: number;
  timedRemainingSeconds: number;
  isTimedPaused: boolean;
  totalRestSeconds: number;
  activeTimeSeconds: number;
  elapsedSeconds: number;
  completedSets: CompletedSet[];
  exerciseStates: ActiveWorkoutExerciseState[];
  visualAlert?: string | null;
}

export interface BodyMeasurement {
  id?: number;
  date: string;
  weight?: number;
  height?: number;
  neck?: number;
  shoulders?: number;
  chest?: number;
  rightArm?: number;
  leftArm?: number;
  waist?: number;
  abdomen?: number;
  hip?: number;
  rightThigh?: number;
  leftThigh?: number;
  rightCalf?: number;
  leftCalf?: number;
  bodyFat?: number;
  notes?: string;
  createdAt: string;
}

export interface LibraryExercise {
  id?: number;
  name: string;
  muscleGroup: MuscleGroup;
  type: ExerciseType;
  description?: string;
  equipment?: string;
  notes?: string;
  media?: ExerciseMedia;
  createdAt: string;
  updatedAt: string;
}

export interface AppSettings {
  id?: number;
  defaultRestSeconds: number;
  weightUnit: WeightUnit;
  measureUnit: MeasureUnit;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  theme: Theme;
}

export interface ExportData {
  version: string;
  exportedAt: string;
  profile?: UserProfile;
  plans: WorkoutPlan[];
  days: WorkoutDay[];
  exercises: Exercise[];
  history: WorkoutHistory[];
  measurements: BodyMeasurement[];
  library: LibraryExercise[];
  settings?: AppSettings;
}

export const WEEKDAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const WEEKDAY_FULL = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

export const MUSCLE_GROUP_LABELS: Record<MuscleGroup, string> = {
  chest: 'Peito',
  back: 'Costas',
  shoulders: 'Ombros',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  forearms: 'Antebraço',
  core: 'Core/Abdômen',
  glutes: 'Glúteos',
  quadriceps: 'Quadríceps',
  hamstrings: 'Isquiotibiais',
  calves: 'Panturrilha',
  full_body: 'Corpo inteiro',
  other: 'Outro',
};

export const EXERCISE_TYPE_LABELS: Record<ExerciseType, string> = {
  strength: 'Musculação',
  cardio: 'Cardio',
  stretching: 'Alongamento',
  mobility: 'Mobilidade',
  functional: 'Funcional',
  running: 'Corrida',
  warmup: 'Aquecimento',
};
