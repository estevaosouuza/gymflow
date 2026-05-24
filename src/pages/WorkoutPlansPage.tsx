import { useEffect, useMemo, useState } from 'react';
import { db } from '../db/database';
import type { BodyMeasurement, Exercise, ExerciseType, MuscleGroup, UserProfile, WorkoutDay, WorkoutPlan } from '../types';
import { EXERCISE_TYPE_LABELS, MUSCLE_GROUP_LABELS, WEEKDAY_LABELS } from '../types';
import { useAppContext } from '../contexts/AppContext';
import { Modal } from '../components/common/Modal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { generateWorkoutPlanWithAI } from '../services/aiWorkoutAgent';
import {
  EXERCISE_IMAGE_LIBRARY,
  findBestImageByExerciseName,
  toOptionalExerciseNameFromImage,
  type ExerciseImageOption,
} from '../data/exerciseImageLibrary';

function nowIso() {
  return new Date().toISOString();
}

function toDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseDateInput(value: string): Date | null {
  if (!value) return null;
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return null;
  const parsed = new Date(year, month - 1, day);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

function calculateCycleEndDate(startDate: string, cycleWeeks: number): string {
  const parsed = parseDateInput(startDate);
  if (!parsed) return '';
  const safeWeeks = Math.max(1, Math.floor(cycleWeeks || 1));
  const endDate = new Date(parsed);
  endDate.setDate(endDate.getDate() + safeWeeks * 7);
  return toDateInputValue(endDate);
}

function formatDateWithWeekday(dateInput: string): string {
  const parsed = parseDateInput(dateInput);
  if (!parsed) return 'Data invalida';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    weekday: 'long',
  }).format(parsed);
}

function makeDefaultPlanForm(): PlanForm {
  const startDate = toDateInputValue(new Date());
  const cycleWeeks = 12;
  return {
    name: '',
    goal: '',
    notes: '',
    active: true,
    cycleWeeks,
    cycleStartDate: startDate,
    cycleEndDate: calculateCycleEndDate(startDate, cycleWeeks),
  };
}

function withoutId<T extends { id?: number }>(item: T): Omit<T, 'id'> {
  // Preserve all data except id so duplicates create a new record.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id: _id, ...rest } = item;
  return rest;
}

async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

interface PlanForm {
  name: string;
  goal: string;
  notes: string;
  active: boolean;
  cycleWeeks: number;
  cycleStartDate: string;
  cycleEndDate: string;
}

interface DayForm {
  name: string;
  weekDays: number[];
  scheduledTime: string;
  notes: string;
}

interface ExerciseForm {
  name: string;
  muscleGroup: MuscleGroup;
  type: ExerciseType;
  sets: number;
  reps: string;
  load: string;
  restSeconds: number;
  executionTimeSeconds: number;
  notes: string;
  media?: Exercise['media'];
}

type ExerciseApplyScope = 'day' | 'plan';

interface CopyExerciseModalState {
  exercise: Exercise;
  targetPlanId: number | null;
  targetDayId: number | null;
}

interface DuplicateDayModalState {
  day: WorkoutDay;
  targetPlanId: number | null;
  name: string;
}

interface AIScheduleSlotForm {
  weekDay: number;
  enabled: boolean;
  durationMinutes: number;
}

interface AIPlanForm {
  planName: string;
  objective: string;
  cycleWeeks: number;
  slots: AIScheduleSlotForm[];
}

function makeDefaultAIPlanForm(profile?: UserProfile): AIPlanForm {
  return {
    planName: 'Plano IA',
    objective: profile?.goal || 'Hipertrofia e condicionamento',
    cycleWeeks: 12,
    slots: WEEKDAY_LABELS.map((_, index) => ({
      weekDay: index,
      enabled: index >= 1 && index <= 3,
      durationMinutes: 60,
    })),
  };
}

const defaultExerciseForm: ExerciseForm = {
  name: '',
  muscleGroup: 'chest',
  type: 'strength',
  sets: 3,
  reps: '10-12',
  load: '',
  restSeconds: 60,
  executionTimeSeconds: 0,
  notes: '',
};

export function WorkoutPlansPage() {
  const { settings, showToast } = useAppContext();
  const [plans, setPlans] = useState<WorkoutPlan[]>([]);
  const [days, setDays] = useState<WorkoutDay[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);

  const [selectedPlanId, setSelectedPlanId] = useState<number | null>(null);
  const [selectedDayId, setSelectedDayId] = useState<number | null>(null);

  const [isPlanModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<WorkoutPlan | null>(null);
  const [planForm, setPlanForm] = useState<PlanForm>(makeDefaultPlanForm());

  const [isDayModalOpen, setDayModalOpen] = useState(false);
  const [editingDay, setEditingDay] = useState<WorkoutDay | null>(null);
  const [dayForm, setDayForm] = useState<DayForm>({ name: '', weekDays: [1], scheduledTime: '', notes: '' });

  const [isAIModalOpen, setAIModalOpen] = useState(false);
  const [aiPlanForm, setAIPlanForm] = useState<AIPlanForm>(makeDefaultAIPlanForm());

  const [isExerciseModalOpen, setExerciseModalOpen] = useState(false);
  const [editingExercise, setEditingExercise] = useState<Exercise | null>(null);
  const [exerciseForm, setExerciseForm] = useState<ExerciseForm>(defaultExerciseForm);
  const [exerciseApplyScope, setExerciseApplyScope] = useState<ExerciseApplyScope>('day');
  const [exerciseQuery, setExerciseQuery] = useState('');
  const [imageSearch, setImageSearch] = useState('');
  const [useImageNameAsExerciseName, setUseImageNameAsExerciseName] = useState(false);
  const [isImageLibraryOpen, setImageLibraryOpen] = useState(false);
  const [copyExerciseModal, setCopyExerciseModal] = useState<CopyExerciseModalState | null>(null);
  const [duplicateDayModal, setDuplicateDayModal] = useState<DuplicateDayModalState | null>(null);

  const [confirmDelete, setConfirmDelete] = useState<null | { type: 'plan' | 'day' | 'exercise'; id: number }>(null);

  async function loadData() {
    const [plansData, daysData, exercisesData] = await Promise.all([
      db.plans.orderBy('createdAt').reverse().toArray(),
      db.days.toArray(),
      db.exercises.toArray(),
    ]);

    setPlans(plansData);
    setDays(daysData);
    setExercises(exercisesData);

    if (!selectedPlanId && plansData[0]?.id) setSelectedPlanId(plansData[0].id);
  }

  useEffect(() => {
    loadData();
  }, []);

  const planDays = useMemo(() => {
    if (!selectedPlanId) return [];
    return days.filter((d) => d.planId === selectedPlanId).sort((a, b) => a.order - b.order);
  }, [days, selectedPlanId]);

  const selectedPlan = useMemo(
    () => plans.find((plan) => plan.id === selectedPlanId) ?? null,
    [plans, selectedPlanId]
  );

  useEffect(() => {
    if (!selectedDayId && planDays[0]?.id) setSelectedDayId(planDays[0].id);
    if (selectedDayId && !planDays.some((d) => d.id === selectedDayId)) {
      setSelectedDayId(planDays[0]?.id ?? null);
    }
  }, [planDays, selectedDayId]);

  const dayExercises = useMemo(() => {
    if (!selectedDayId) return [];
    return exercises.filter((e) => e.dayId === selectedDayId).sort((a, b) => a.order - b.order);
  }, [exercises, selectedDayId]);

  const visibleDayExercises = useMemo(() => {
    const query = exerciseQuery.trim().toLowerCase();
    if (!query) return dayExercises;
    return dayExercises.filter((exercise) => {
      const label = `${exercise.name} ${MUSCLE_GROUP_LABELS[exercise.muscleGroup]} ${EXERCISE_TYPE_LABELS[exercise.type]}`.toLowerCase();
      return label.includes(query);
    });
  }, [dayExercises, exerciseQuery]);

  const availableCopyDays = useMemo(() => {
    if (!copyExerciseModal?.targetPlanId) return [];
    return days
      .filter((day) => day.planId === copyExerciseModal.targetPlanId)
      .sort((a, b) => a.order - b.order);
  }, [copyExerciseModal, days]);

  function openCreatePlan() {
    setEditingPlan(null);
    setPlanForm(makeDefaultPlanForm());
    setPlanModalOpen(true);
  }

  function openEditPlan(plan: WorkoutPlan) {
    const startDate = plan.cycleStartDate || toDateInputValue(new Date(plan.createdAt));
    const cycleWeeks = Math.max(1, Math.floor(plan.cycleWeeks || 12));
    const cycleEndDate = plan.cycleEndDate || calculateCycleEndDate(startDate, cycleWeeks);

    setEditingPlan(plan);
    setPlanForm({
      name: plan.name,
      goal: plan.goal ?? '',
      notes: plan.notes ?? '',
      active: plan.active,
      cycleWeeks,
      cycleStartDate: startDate,
      cycleEndDate,
    });
    setPlanModalOpen(true);
  }

  async function savePlan() {
    if (!planForm.name.trim()) return showToast('Informe o nome da ficha', 'warning');
    if (!planForm.cycleStartDate) return showToast('Informe a data inicial do ciclo', 'warning');
    if (planForm.cycleWeeks < 1) return showToast('Informe ao menos 1 semana de ciclo', 'warning');
    if (!planForm.cycleEndDate) return showToast('Informe a data final do ciclo', 'warning');

    const startDate = parseDateInput(planForm.cycleStartDate);
    const endDate = parseDateInput(planForm.cycleEndDate);
    if (!startDate || !endDate) return showToast('Datas do ciclo invalidas', 'warning');
    if (endDate < startDate) return showToast('A data final deve ser igual ou maior que a data inicial', 'warning');

    const timestamp = nowIso();
    const normalizedWeeks = Math.max(1, Math.floor(planForm.cycleWeeks));
    const normalizedStart = planForm.cycleStartDate;
    const normalizedEnd = planForm.cycleEndDate;

    if (editingPlan?.id) {
      const cycleChanged =
        editingPlan.cycleWeeks !== normalizedWeeks ||
        editingPlan.cycleStartDate !== normalizedStart ||
        editingPlan.cycleEndDate !== normalizedEnd;

      await db.plans.update(editingPlan.id, {
        ...editingPlan,
        name: planForm.name.trim(),
        goal: planForm.goal.trim(),
        notes: planForm.notes.trim(),
        active: planForm.active,
        cycleWeeks: normalizedWeeks,
        cycleStartDate: normalizedStart,
        cycleEndDate: normalizedEnd,
        cycleCompletedNotifiedAt: cycleChanged ? undefined : editingPlan.cycleCompletedNotifiedAt,
        updatedAt: timestamp,
      });
      showToast('Ficha atualizada', 'success');
    } else {
      const id = await db.plans.add({
        name: planForm.name.trim(),
        goal: planForm.goal.trim(),
        notes: planForm.notes.trim(),
        active: planForm.active,
        cycleWeeks: normalizedWeeks,
        cycleStartDate: normalizedStart,
        cycleEndDate: normalizedEnd,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
      setSelectedPlanId(id ?? null);
      showToast('Ficha criada', 'success');
    }

    setPlanModalOpen(false);
    await loadData();
  }

  async function duplicatePlan(plan: WorkoutPlan) {
    const ts = nowIso();
    const duplicatedCycleWeeks = Math.max(1, Math.floor(plan.cycleWeeks || 12));
    const duplicatedCycleStart = toDateInputValue(new Date());
    const duplicatedCycleEnd = calculateCycleEndDate(duplicatedCycleStart, duplicatedCycleWeeks);

    const newPlanId = await db.plans.add({
      ...withoutId(plan),
      name: `${plan.name} (Cópia)`,
      cycleWeeks: duplicatedCycleWeeks,
      cycleStartDate: duplicatedCycleStart,
      cycleEndDate: duplicatedCycleEnd,
      cycleCompletedNotifiedAt: undefined,
      createdAt: ts,
      updatedAt: ts,
    });
    if (!newPlanId) throw new Error('Falha ao duplicar ficha');

    const originalDays = (await db.days.where('planId').equals(plan.id!).toArray()).sort((a, b) => a.order - b.order);
    for (const day of originalDays) {
      const newDayId = await db.days.add({
        ...withoutId(day),
        planId: newPlanId,
        createdAt: ts,
        updatedAt: ts,
      });
      if (!newDayId) continue;

      const originalExercises = (await db.exercises.where('dayId').equals(day.id!).toArray()).sort((a, b) => a.order - b.order);
      for (const ex of originalExercises) {
        await db.exercises.add({
          ...withoutId(ex),
          dayId: newDayId,
          createdAt: ts,
          updatedAt: ts,
        });
      }
    }

    showToast('Ficha duplicada com dias e exercícios', 'success');
    await loadData();
  }

  async function deletePlan(planId: number) {
    const planDaysToDelete = await db.days.where('planId').equals(planId).toArray();
    const dayIds = planDaysToDelete.map((d) => d.id!).filter(Boolean);

    await db.transaction('rw', [db.plans, db.days, db.exercises], async () => {
      await db.plans.delete(planId);
      for (const dayId of dayIds) {
        await db.exercises.where('dayId').equals(dayId).delete();
      }
      await db.days.where('planId').equals(planId).delete();
    });

    if (selectedPlanId === planId) {
      setSelectedPlanId(null);
      setSelectedDayId(null);
    }

    showToast('Ficha excluída', 'success');
    await loadData();
  }

  function openCreateDay() {
    if (!selectedPlanId) return;
    setEditingDay(null);
    setDayForm({ name: '', weekDays: [1], scheduledTime: '', notes: '' });
    setDayModalOpen(true);
  }

  function openEditDay(day: WorkoutDay) {
    setEditingDay(day);
    setDayForm({
      name: day.name,
      weekDays: day.weekDays,
      scheduledTime: day.scheduledTime ?? '',
      notes: day.notes ?? '',
    });
    setDayModalOpen(true);
  }

  async function saveDay() {
    if (!selectedPlanId) return;
    if (!dayForm.name.trim()) return showToast('Informe o nome do dia', 'warning');
    const ts = nowIso();

    if (editingDay?.id) {
      await db.days.update(editingDay.id, {
        ...editingDay,
        name: dayForm.name.trim(),
        notes: dayForm.notes.trim(),
        weekDays: dayForm.weekDays,
        scheduledTime: dayForm.scheduledTime || undefined,
        updatedAt: ts,
      });
      showToast('Dia atualizado', 'success');
    } else {
      const nextOrder = planDays.length + 1;
      const id = await db.days.add({
        planId: selectedPlanId,
        name: dayForm.name.trim(),
        weekDays: dayForm.weekDays,
        scheduledTime: dayForm.scheduledTime || undefined,
        order: nextOrder,
        notes: dayForm.notes.trim(),
        createdAt: ts,
        updatedAt: ts,
      });
      setSelectedDayId(id ?? null);
      showToast('Dia criado', 'success');
    }

    setDayModalOpen(false);
    await loadData();
  }

  async function duplicateDay(day: WorkoutDay) {
    setDuplicateDayModal({
      day,
      targetPlanId: day.planId,
      name: `${day.name} (Cópia)`,
    });
  }

  async function confirmDuplicateDay() {
    if (!duplicateDayModal?.targetPlanId) return showToast('Selecione a ficha de destino', 'warning');
    if (!duplicateDayModal.name.trim()) return showToast('Informe o nome do treino duplicado', 'warning');

    const ts = nowIso();
    const targetPlanDays = days.filter((item) => item.planId === duplicateDayModal.targetPlanId);
    const newDayId = await db.days.add({
      ...withoutId(duplicateDayModal.day),
      planId: duplicateDayModal.targetPlanId,
      name: duplicateDayModal.name.trim(),
      order: targetPlanDays.length + 1,
      createdAt: ts,
      updatedAt: ts,
    });
    if (!newDayId) throw new Error('Falha ao duplicar dia');

    const dayExercisesToCopy = (await db.exercises.where('dayId').equals(duplicateDayModal.day.id!).toArray()).sort((a, b) => a.order - b.order);
    for (const ex of dayExercisesToCopy) {
      await db.exercises.add({
        ...withoutId(ex),
        dayId: newDayId,
        createdAt: ts,
        updatedAt: ts,
      });
    }

    showToast('Treino duplicado com exercícios', 'success');
    setDuplicateDayModal(null);
    await loadData();
  }

  async function deleteDay(dayId: number) {
    await db.transaction('rw', [db.days, db.exercises], async () => {
      await db.exercises.where('dayId').equals(dayId).delete();
      await db.days.delete(dayId);
    });

    if (selectedDayId === dayId) setSelectedDayId(null);
    showToast('Dia excluído', 'success');
    await loadData();
  }

  async function moveDay(dayId: number, direction: -1 | 1) {
    const index = planDays.findIndex((d) => d.id === dayId);
    const targetIndex = index + direction;
    if (index < 0 || targetIndex < 0 || targetIndex >= planDays.length) return;

    const current = planDays[index];
    const target = planDays[targetIndex];

    await db.days.update(current.id!, { order: target.order });
    await db.days.update(target.id!, { order: current.order });

    await loadData();
  }

  function openCreateExercise() {
    if (!selectedDayId) return;
    setEditingExercise(null);
    setExerciseForm({ ...defaultExerciseForm, restSeconds: settings.defaultRestSeconds });
    setExerciseApplyScope('day');
    setImageSearch('');
    setUseImageNameAsExerciseName(false);
    setImageLibraryOpen(false);
    setExerciseModalOpen(true);
  }

  function openEditExercise(ex: Exercise) {
    setEditingExercise(ex);
    setExerciseForm({
      name: ex.name,
      muscleGroup: ex.muscleGroup,
      type: ex.type,
      sets: ex.sets,
      reps: ex.reps,
      load: ex.load ?? '',
      restSeconds: ex.restSeconds,
      executionTimeSeconds: ex.executionTimeSeconds ?? 0,
      notes: ex.notes ?? '',
      media: ex.media,
    });
    setExerciseApplyScope('day');
    setImageSearch('');
    setUseImageNameAsExerciseName(false);
    setImageLibraryOpen(false);
    setExerciseModalOpen(true);
  }

  const suggestedImage = useMemo(
    () => findBestImageByExerciseName(exerciseForm.name),
    [exerciseForm.name]
  );

  const filteredImages = useMemo(() => {
    const query = imageSearch.trim().toLowerCase();
    if (!query) return EXERCISE_IMAGE_LIBRARY;

    return EXERCISE_IMAGE_LIBRARY.filter((item) =>
      item.label.toLowerCase().includes(query) || item.fileName.toLowerCase().includes(query)
    );
  }, [imageSearch]);

  function applyLibraryImage(option: ExerciseImageOption) {
    const optionalName = toOptionalExerciseNameFromImage(option);
    const nextName = useImageNameAsExerciseName
      ? optionalName
      : exerciseForm.name;

    setExerciseForm((prev) => ({
      ...prev,
      name: nextName,
      media: {
        type: 'image',
        dataUrl: option.dataUrl,
        name: option.fileName,
      },
    }));
  }

  function openCopyExercise(exercise: Exercise) {
    setCopyExerciseModal({
      exercise,
      targetPlanId: selectedPlanId,
      targetDayId: selectedDayId,
    });
  }

  async function confirmCopyExercise() {
    if (!copyExerciseModal?.targetDayId) return showToast('Selecione o dia de destino', 'warning');

    const ts = nowIso();
    const nextOrder = exercises.filter((item) => item.dayId === copyExerciseModal.targetDayId).length + 1;
    await db.exercises.add({
      ...withoutId(copyExerciseModal.exercise),
      dayId: copyExerciseModal.targetDayId,
      order: nextOrder,
      createdAt: ts,
      updatedAt: ts,
    });

    showToast('Exercício copiado para o treino de destino', 'success');
    setCopyExerciseModal(null);
    await loadData();
  }

  async function saveExercise() {
    if (!selectedDayId) return;
    if (!exerciseForm.name.trim()) return showToast('Informe o nome do exercício', 'warning');

    const ts = nowIso();
    if (editingExercise?.id) {
      const normalizedName = exerciseForm.name.trim();
      const originalName = editingExercise.name.trim();

      if (exerciseApplyScope === 'plan' && selectedPlanId && normalizedName !== originalName) {
        const planDayIds = days
          .filter((day) => day.planId === selectedPlanId)
          .map((day) => day.id!)
          .filter(Boolean);

        const targetExercises = exercises.filter(
          (item) => planDayIds.includes(item.dayId) && item.name.trim() === originalName
        );

        await db.transaction('rw', [db.exercises], async () => {
          for (const target of targetExercises) {
            await db.exercises.update(target.id!, {
              name: normalizedName,
              muscleGroup: exerciseForm.muscleGroup,
              type: exerciseForm.type,
              media: exerciseForm.media,
              updatedAt: ts,
            });
          }

          await db.exercises.update(editingExercise.id!, {
            ...editingExercise,
            ...exerciseForm,
            name: normalizedName,
            order: editingExercise.order,
            updatedAt: ts,
          });
        });
        showToast('Exercício atualizado em definitivo na ficha', 'success');
      } else {
        await db.exercises.update(editingExercise.id, {
          ...editingExercise,
          ...exerciseForm,
          name: normalizedName,
          order: editingExercise.order,
          updatedAt: ts,
        });
        showToast('Exercício atualizado', 'success');
      }
    } else {
      await db.exercises.add({
        dayId: selectedDayId,
        ...exerciseForm,
        name: exerciseForm.name.trim(),
        executionTimeSeconds: exerciseForm.executionTimeSeconds || undefined,
        order: dayExercises.length + 1,
        createdAt: ts,
        updatedAt: ts,
      });
      showToast('Exercício criado', 'success');
    }

    setExerciseModalOpen(false);
    await loadData();
  }

  async function duplicateExercise(ex: Exercise) {
    const ts = nowIso();
    await db.exercises.add({
      ...withoutId(ex),
      name: `${ex.name} (Cópia)`,
      order: dayExercises.length + 1,
      createdAt: ts,
      updatedAt: ts,
    });
    showToast('Exercício duplicado', 'success');
    await loadData();
  }

  async function deleteExercise(id: number) {
    await db.exercises.delete(id);
    showToast('Exercício excluído', 'success');
    await loadData();
  }

  async function moveExercise(exerciseId: number, direction: -1 | 1) {
    const index = dayExercises.findIndex((e) => e.id === exerciseId);
    const targetIndex = index + direction;
    if (index < 0 || targetIndex < 0 || targetIndex >= dayExercises.length) return;

    const current = dayExercises[index];
    const target = dayExercises[targetIndex];

    await db.exercises.update(current.id!, { order: target.order });
    await db.exercises.update(target.id!, { order: current.order });
    await loadData();
  }

  async function openAIGenerator() {
    const profile = await db.profiles.toCollection().first();
    setAIPlanForm(makeDefaultAIPlanForm(profile));
    setAIModalOpen(true);
  }

  function toggleAISlot(weekDay: number, enabled: boolean) {
    setAIPlanForm((prev) => ({
      ...prev,
      slots: prev.slots.map((slot) => (slot.weekDay === weekDay ? { ...slot, enabled } : slot)),
    }));
  }

  function updateAISlotDuration(weekDay: number, durationMinutes: number) {
    setAIPlanForm((prev) => ({
      ...prev,
      slots: prev.slots.map((slot) => (slot.weekDay === weekDay ? { ...slot, durationMinutes } : slot)),
    }));
  }

  async function generatePlanWithAI() {
    const enabledSlots = aiPlanForm.slots.filter((slot) => slot.enabled);
    if (!aiPlanForm.planName.trim()) return showToast('Informe o nome da ficha gerada', 'warning');
    if (!enabledSlots.length) return showToast('Selecione ao menos um dia para treinar', 'warning');

    const [profile, latestMeasurement, history] = await Promise.all([
      db.profiles.toCollection().first(),
      db.measurements.orderBy('date').last() as Promise<BodyMeasurement | undefined>,
      db.history.orderBy('date').reverse().toArray(),
    ]);

    const generated = generateWorkoutPlanWithAI({
      planName: aiPlanForm.planName.trim(),
      objective: aiPlanForm.objective.trim(),
      cycleWeeks: Math.max(1, Math.floor(aiPlanForm.cycleWeeks || 12)),
      slots: enabledSlots.map((slot) => ({
        weekDay: slot.weekDay,
        durationMinutes: Math.max(30, Math.min(slot.durationMinutes || 60, 180)),
      })),
      profile,
      latestMeasurement,
      history,
    });

    const ts = nowIso();
    const cycleStartDate = toDateInputValue(new Date());
    const cycleEndDate = calculateCycleEndDate(cycleStartDate, generated.cycleWeeks);

    const newPlanId = await db.transaction('rw', [db.plans, db.days, db.exercises], async () => {
      const createdPlanId = await db.plans.add({
        name: generated.name,
        goal: generated.goal,
        notes: generated.notes,
        active: true,
        cycleWeeks: generated.cycleWeeks,
        cycleStartDate,
        cycleEndDate,
        createdAt: ts,
        updatedAt: ts,
      });
      if (!createdPlanId) throw new Error('Falha ao criar ficha automática');

      for (let dayIndex = 0; dayIndex < generated.days.length; dayIndex += 1) {
        const generatedDay = generated.days[dayIndex];
        const createdDayId = await db.days.add({
          planId: createdPlanId,
          name: generatedDay.name,
          weekDays: generatedDay.weekDays,
          scheduledTime: generatedDay.scheduledTime,
          order: dayIndex + 1,
          notes: generatedDay.notes,
          createdAt: ts,
          updatedAt: ts,
        });
        if (!createdDayId) throw new Error('Falha ao criar dia automático');

        for (let exerciseIndex = 0; exerciseIndex < generatedDay.exercises.length; exerciseIndex += 1) {
          const generatedExercise = generatedDay.exercises[exerciseIndex];
          const suggestedImage = findBestImageByExerciseName(generatedExercise.name);

          await db.exercises.add({
            dayId: createdDayId,
            name: generatedExercise.name,
            muscleGroup: generatedExercise.muscleGroup,
            type: generatedExercise.type,
            sets: generatedExercise.sets,
            reps: generatedExercise.reps,
            load: generatedExercise.load,
            restSeconds: generatedExercise.restSeconds,
            executionTimeSeconds: generatedExercise.executionTimeSeconds,
            notes: generatedExercise.notes,
            media: suggestedImage
              ? {
                  type: 'image',
                  dataUrl: suggestedImage.dataUrl,
                  name: suggestedImage.fileName,
                }
              : undefined,
            order: exerciseIndex + 1,
            createdAt: ts,
            updatedAt: ts,
          });
        }
      }

      return createdPlanId;
    });

    setAIModalOpen(false);
    setSelectedPlanId(newPlanId ?? null);
    setSelectedDayId(null);
    showToast('Ficha gerada pela IA com base no seu histórico e tempo disponível', 'success');
    await loadData();
  }

  return (
    <div className="page page--plans">
      <section className="card plans-flow-card">
        <div className="section-head">
          <h2>Fluxo recomendado</h2>
        </div>
        <p className="muted">1) Escolha/crie uma ficha → 2) Monte os dias de treino → 3) Adicione os exercícios.</p>
        <p className="muted">Dica: use "Gerar com IA" para criar uma base e depois personalize.</p>
      </section>

      <section className="card">
        <div className="section-head">
          <h2>Fichas</h2>
          <div className="row-actions">
            <button className="btn btn--secondary" onClick={openAIGenerator}>Gerar com IA</button>
            <button className="btn btn--primary" onClick={openCreatePlan}>+ Nova ficha</button>
          </div>
        </div>

        <div className="chips-wrap">
          {plans.map((plan) => (
            <button
              key={plan.id}
              className={`chip ${selectedPlanId === plan.id ? 'chip--active' : ''}`}
              onClick={() => setSelectedPlanId(plan.id!)}
            >
              {plan.name}
              {!plan.active && <span className="chip__meta">Inativa</span>}
            </button>
          ))}
          {!plans.length && <p className="muted">Crie sua primeira ficha para começar.</p>}
        </div>

        {selectedPlanId && (
          <div className="row-actions plan-toolbar">
            <span className="muted">Selecionada: <strong>{selectedPlan?.name}</strong></span>
            <div className="plan-toolbar__group">
              <button className="btn btn--secondary" onClick={() => openEditPlan(plans.find((p) => p.id === selectedPlanId)!)}>Editar ficha</button>
              <button className="btn btn--secondary" onClick={() => duplicatePlan(plans.find((p) => p.id === selectedPlanId)!)}>Duplicar ficha</button>
              <button className="btn btn--danger" onClick={() => setConfirmDelete({ type: 'plan', id: selectedPlanId })}>Excluir</button>
            </div>
          </div>
        )}
      </section>

      {selectedPlanId && (
        <section className="card">
          <div className="section-head">
            <h2>Dias de treino</h2>
            <button className="btn btn--primary" onClick={openCreateDay}>+ Novo dia</button>
          </div>

          <div className="list-cards">
            {planDays.map((day) => (
              <div key={day.id} className={`list-card ${selectedDayId === day.id ? 'list-card--active' : ''}`}>
                <button className="list-card__main" onClick={() => setSelectedDayId(day.id!)}>
                  <div className="list-card__title">{day.order}. {day.name}</div>
                  <div className="list-card__desc">
                    {day.weekDays.map((w) => WEEKDAY_LABELS[w]).join(', ')}
                    {day.scheduledTime ? ` • ${day.scheduledTime}` : ''}
                  </div>
                </button>
                <div className="list-card__actions">
                  <button className="icon-btn" title="Subir" onClick={() => moveDay(day.id!, -1)} aria-label="Subir">↑</button>
                  <button className="icon-btn" title="Descer" onClick={() => moveDay(day.id!, 1)} aria-label="Descer">↓</button>
                  <button className="icon-btn" title="Editar" onClick={() => openEditDay(day)} aria-label="Editar">✎</button>
                  <button className="icon-btn" title="Duplicar" onClick={() => duplicateDay(day)} aria-label="Duplicar">⎘</button>
                  <button className="icon-btn danger" title="Excluir" onClick={() => setConfirmDelete({ type: 'day', id: day.id! })} aria-label="Excluir">🗑</button>
                </div>
              </div>
            ))}
            {!planDays.length && <p className="muted">Nenhum dia criado nesta ficha ainda.</p>}
          </div>
        </section>
      )}

      {selectedDayId && (
        <section className="card">
          <div className="section-head">
            <h2>Exercícios do dia</h2>
            <button className="btn btn--primary" onClick={openCreateExercise}>+ Novo exercício</button>
          </div>

          <label className="field">
            Buscar exercício no dia
            <input
              placeholder="Ex: supino, costas, cardio"
              value={exerciseQuery}
              onChange={(e) => setExerciseQuery(e.target.value)}
            />
          </label>

          <div className="list-cards">
            {visibleDayExercises.map((exercise) => (
              <div key={exercise.id} className="list-card list-card--exercise">
                <div className="list-card__main no-button list-card__main--exercise">
                  <div className="list-card__media-col">
                    {exercise.media?.type === 'image' && (
                      <img src={exercise.media.dataUrl} alt={exercise.name} className="media-thumb media-thumb--exercise" />
                    )}
                    {exercise.media?.type === 'video' && (
                      <video src={exercise.media.dataUrl} className="media-thumb media-thumb--exercise" muted controls />
                    )}
                  </div>
                  <div className="list-card__text-col">
                    <div className="list-card__title">{exercise.order}. {exercise.name}</div>
                    <div className="list-card__desc">
                      {MUSCLE_GROUP_LABELS[exercise.muscleGroup]} • {EXERCISE_TYPE_LABELS[exercise.type]} • {exercise.sets}x{exercise.reps} • Descanso {exercise.restSeconds}s
                    </div>
                  </div>
                </div>
                <div className="list-card__actions">
                  <button className="icon-btn" title="Subir" onClick={() => moveExercise(exercise.id!, -1)} aria-label="Subir">↑</button>
                  <button className="icon-btn" title="Descer" onClick={() => moveExercise(exercise.id!, 1)} aria-label="Descer">↓</button>
                  <button className="icon-btn" title="Editar" onClick={() => openEditExercise(exercise)} aria-label="Editar">✎</button>
                  <button className="icon-btn" title="Copiar" onClick={() => openCopyExercise(exercise)} aria-label="Copiar">⇄</button>
                  <button className="icon-btn" title="Duplicar" onClick={() => duplicateExercise(exercise)} aria-label="Duplicar">⎘</button>
                  <button className="icon-btn danger" title="Excluir" onClick={() => setConfirmDelete({ type: 'exercise', id: exercise.id! })} aria-label="Excluir">🗑</button>
                </div>
              </div>
            ))}
            {!visibleDayExercises.length && (
              <p className="muted">
                {dayExercises.length ? 'Nenhum exercício encontrado para a busca.' : 'Nenhum exercício cadastrado neste dia.'}
              </p>
            )}
          </div>
        </section>
      )}

      <Modal isOpen={isPlanModalOpen} onClose={() => setPlanModalOpen(false)} title={editingPlan ? 'Editar ficha' : 'Nova ficha'}>
        <div className="form-grid">
          <label className="field">
            Nome
            <input value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} />
          </label>
          <label className="field">
            Objetivo
            <input value={planForm.goal} onChange={(e) => setPlanForm({ ...planForm, goal: e.target.value })} />
          </label>
          <label className="field">
            Observações
            <textarea value={planForm.notes} onChange={(e) => setPlanForm({ ...planForm, notes: e.target.value })} />
          </label>

          <div className="field-row">
            <label className="field">
              Duracao do ciclo (semanas)
              <input
                type="number"
                min={1}
                value={planForm.cycleWeeks}
                onChange={(e) => {
                  const cycleWeeks = Math.max(1, Number(e.target.value) || 1);
                  setPlanForm({
                    ...planForm,
                    cycleWeeks,
                    cycleEndDate: calculateCycleEndDate(planForm.cycleStartDate, cycleWeeks),
                  });
                }}
              />
            </label>
            <label className="field">
              Inicio do ciclo
              <input
                type="date"
                value={planForm.cycleStartDate}
                onChange={(e) => {
                  const cycleStartDate = e.target.value;
                  setPlanForm({
                    ...planForm,
                    cycleStartDate,
                    cycleEndDate: calculateCycleEndDate(cycleStartDate, planForm.cycleWeeks),
                  });
                }}
              />
            </label>
            <label className="field">
              Data final do ciclo
              <input
                type="date"
                value={planForm.cycleEndDate}
                onChange={(e) => setPlanForm({ ...planForm, cycleEndDate: e.target.value })}
              />
            </label>
          </div>

          <p className="muted">
            Termino previsto: <strong>{formatDateWithWeekday(planForm.cycleEndDate)}</strong>
          </p>

          <label className="field inline-field">
            <input type="checkbox" checked={planForm.active} onChange={(e) => setPlanForm({ ...planForm, active: e.target.checked })} />
            Ficha ativa
          </label>
          <div className="modal-actions">
            <button className="btn btn--secondary" onClick={() => setPlanModalOpen(false)}>Cancelar</button>
            <button className="btn btn--primary" onClick={savePlan}>Salvar</button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={isAIModalOpen} onClose={() => setAIModalOpen(false)} title="Gerar treino com IA gratuita">
        <div className="form-grid">
          <p className="muted">
            A IA local usa perfil, medidas e histórico para montar sua ficha automaticamente. Informe quantos minutos você tem para cada dia para o volume ficar coerente.
          </p>

          <label className="field">
            Nome da ficha
            <input
              value={aiPlanForm.planName}
              onChange={(e) => setAIPlanForm((prev) => ({ ...prev, planName: e.target.value }))}
            />
          </label>

          <div className="field-row">
            <label className="field">
              Objetivo principal
              <input
                value={aiPlanForm.objective}
                onChange={(e) => setAIPlanForm((prev) => ({ ...prev, objective: e.target.value }))}
                placeholder="Ex: Hipertrofia, emagrecimento, condicionamento"
              />
            </label>
            <label className="field">
              Duração (semanas)
              <input
                type="number"
                min={1}
                value={aiPlanForm.cycleWeeks}
                onChange={(e) => setAIPlanForm((prev) => ({ ...prev, cycleWeeks: Math.max(1, Number(e.target.value) || 1) }))}
              />
            </label>
          </div>

          <fieldset className="field image-library-fieldset">
            <legend>Agenda (dias e duração por treino)</legend>
            <div className="form-grid">
              {aiPlanForm.slots.map((slot) => (
                <div key={slot.weekDay} className="field-row">
                  <label className="field inline-field">
                    <input
                      type="checkbox"
                      checked={slot.enabled}
                      onChange={(e) => toggleAISlot(slot.weekDay, e.target.checked)}
                    />
                    {WEEKDAY_LABELS[slot.weekDay]}
                  </label>
                  <label className="field">
                    Duração (min)
                    <input
                      type="number"
                      min={30}
                      max={180}
                      step={5}
                      value={slot.durationMinutes}
                      disabled={!slot.enabled}
                      onChange={(e) => updateAISlotDuration(slot.weekDay, Math.max(30, Number(e.target.value) || 30))}
                    />
                  </label>
                </div>
              ))}
            </div>
          </fieldset>

          <div className="modal-actions">
            <button className="btn btn--secondary" onClick={() => setAIModalOpen(false)}>Cancelar</button>
            <button className="btn btn--primary" onClick={generatePlanWithAI}>Gerar ficha automática</button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={isDayModalOpen} onClose={() => setDayModalOpen(false)} title={editingDay ? 'Editar dia' : 'Novo dia'}>
        <div className="form-grid">
          <label className="field">
            Nome do dia
            <input value={dayForm.name} onChange={(e) => setDayForm({ ...dayForm, name: e.target.value })} />
          </label>
          <label className="field">
            Horário sugerido do treino
            <input
              type="time"
              value={dayForm.scheduledTime}
              onChange={(e) => setDayForm({ ...dayForm, scheduledTime: e.target.value })}
            />
          </label>
          <fieldset className="field image-library-fieldset">
            <legend>Dias da semana</legend>
            <div className="week-grid">
              {WEEKDAY_LABELS.map((w, idx) => (
                <label key={w} className="checkbox-chip">
                  <input
                    type="checkbox"
                    checked={dayForm.weekDays.includes(idx)}
                    onChange={(e) => {
                      const next = e.target.checked
                        ? [...dayForm.weekDays, idx]
                        : dayForm.weekDays.filter((x) => x !== idx);
                      setDayForm({ ...dayForm, weekDays: next.sort((a, b) => a - b) });
                    }}
                  />
                  {w}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="field">
            Observações
            <textarea value={dayForm.notes} onChange={(e) => setDayForm({ ...dayForm, notes: e.target.value })} />
          </label>
          <div className="modal-actions">
            <button className="btn btn--secondary" onClick={() => setDayModalOpen(false)}>Cancelar</button>
            <button className="btn btn--primary" onClick={saveDay}>Salvar</button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={isExerciseModalOpen} onClose={() => setExerciseModalOpen(false)} title={editingExercise ? 'Editar exercício' : 'Novo exercício'}>
        <div className="form-grid">
          <label className="field">
            Nome
            <input value={exerciseForm.name} onChange={(e) => setExerciseForm({ ...exerciseForm, name: e.target.value })} />
          </label>

          {editingExercise && (
            <fieldset className="field image-library-fieldset">
              <legend>Aplicar troca de exercício</legend>
              <label className="inline-field">
                <input
                  type="radio"
                  name="exerciseApplyScope"
                  checked={exerciseApplyScope === 'day'}
                  onChange={() => setExerciseApplyScope('day')}
                />
                Somente neste dia
              </label>
              <label className="inline-field">
                <input
                  type="radio"
                  name="exerciseApplyScope"
                  checked={exerciseApplyScope === 'plan'}
                  onChange={() => setExerciseApplyScope('plan')}
                />
                Em definitivo na ficha (mesmo exercício em todos os dias)
              </label>
            </fieldset>
          )}

          <div className="field-row">
            <label className="field">
              Grupo muscular
              <select value={exerciseForm.muscleGroup} onChange={(e) => setExerciseForm({ ...exerciseForm, muscleGroup: e.target.value as MuscleGroup })}>
                {Object.entries(MUSCLE_GROUP_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </select>
            </label>
            <label className="field">
              Tipo
              <select value={exerciseForm.type} onChange={(e) => setExerciseForm({ ...exerciseForm, type: e.target.value as ExerciseType })}>
                {Object.entries(EXERCISE_TYPE_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="field-row">
            <label className="field">
              Séries
              <input type="number" min={1} value={exerciseForm.sets} onChange={(e) => setExerciseForm({ ...exerciseForm, sets: Number(e.target.value) || 1 })} />
            </label>
            <label className="field">
              Repetições
              <input value={exerciseForm.reps} onChange={(e) => setExerciseForm({ ...exerciseForm, reps: e.target.value })} />
            </label>
            <label className="field">
              Carga ({settings.weightUnit})
              <input value={exerciseForm.load} onChange={(e) => setExerciseForm({ ...exerciseForm, load: e.target.value })} />
            </label>
          </div>

          <div className="field-row">
            <label className="field">
              Descanso (s)
              <input type="number" min={0} value={exerciseForm.restSeconds} onChange={(e) => setExerciseForm({ ...exerciseForm, restSeconds: Number(e.target.value) || 0 })} />
            </label>
            <label className="field">
              Tempo execução (s)
              <input type="number" min={0} value={exerciseForm.executionTimeSeconds} onChange={(e) => setExerciseForm({ ...exerciseForm, executionTimeSeconds: Number(e.target.value) || 0 })} />
            </label>
          </div>

          <label className="field">
            Observações
            <textarea value={exerciseForm.notes} onChange={(e) => setExerciseForm({ ...exerciseForm, notes: e.target.value })} />
          </label>

          <label className="field">
            Mídia (imagem estática: PNG, JPG, GIF, WebP)
            <input
              type="file"
              accept="image/png,image/jpeg,image/gif,image/webp"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (!file.type.startsWith('image/')) {
                  showToast('Apenas imagens são permitidas (PNG, JPG, GIF, WebP)', 'warning');
                  return;
                }
                const dataUrl = await fileToDataUrl(file);
                setExerciseForm({
                  ...exerciseForm,
                  media: {
                    type: 'image',
                    dataUrl,
                    name: file.name,
                  },
                });
              }}
            />
          </label>

          <fieldset className="field image-library-fieldset">
            <legend>Biblioteca de imagens (opcional)</legend>
            <p className="muted">Use busca e rolagem interna para não estender o modal com todas as fotos.</p>

            <label className="inline-field">
              <input
                type="checkbox"
                checked={useImageNameAsExerciseName}
                onChange={(e) => setUseImageNameAsExerciseName(e.target.checked)}
              />
              Usar nome da imagem como nome do exercício
            </label>

            {suggestedImage && (
              <div className="library-suggest-row">
                <span className="muted">Sugestão por nome:</span>
                <button
                  className="btn btn--secondary small"
                  type="button"
                  onClick={() => applyLibraryImage(suggestedImage)}
                >
                  Aplicar {suggestedImage.label}
                </button>
              </div>
            )}

            <div className="row-actions wrap mt-sm">
              <button
                className="btn btn--secondary small"
                type="button"
                onClick={() => setImageLibraryOpen((prev) => !prev)}
              >
                {isImageLibraryOpen ? 'Ocultar biblioteca' : `Abrir biblioteca (${EXERCISE_IMAGE_LIBRARY.length})`}
              </button>
            </div>

            {isImageLibraryOpen && (
              <div className="exercise-image-library-panel">
                <input
                  value={imageSearch}
                  onChange={(e) => setImageSearch(e.target.value)}
                  placeholder="Buscar imagem por nome"
                />

                <div className="exercise-image-library-grid exercise-image-library-grid--scroll">
                  {filteredImages.map((option) => {
                    const isSelected = exerciseForm.media?.type === 'image' && exerciseForm.media?.name === option.fileName;
                    return (
                      <button
                        key={option.key}
                        type="button"
                        className={`exercise-image-card ${isSelected ? 'exercise-image-card--selected' : ''}`}
                        onClick={() => applyLibraryImage(option)}
                      >
                        <img src={option.dataUrl} alt={option.label} className="exercise-image-card__thumb" />
                        <span>{option.label}</span>
                      </button>
                    );
                  })}
                  {!filteredImages.length && <p className="muted">Nenhuma imagem encontrada.</p>}
                </div>
              </div>
            )}
          </fieldset>

          {exerciseForm.media && (
            <div className="media-preview">
              {exerciseForm.media.type === 'image' ? (
                <img src={exerciseForm.media.dataUrl} alt="Pré-visualização" className="media-thumb" />
              ) : (
                <video src={exerciseForm.media.dataUrl} className="media-thumb" controls muted />
              )}
              <button className="btn btn--ghost" onClick={() => setExerciseForm({ ...exerciseForm, media: undefined })}>Remover mídia</button>
            </div>
          )}

          <div className="modal-actions">
            <button className="btn btn--secondary" onClick={() => setExerciseModalOpen(false)}>Cancelar</button>
            <button className="btn btn--primary" onClick={saveExercise}>Salvar</button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={!!copyExerciseModal} onClose={() => setCopyExerciseModal(null)} title="Copiar exercício">
        {copyExerciseModal && (
          <div className="form-grid">
            <p className="muted">Copiando: <strong>{copyExerciseModal.exercise.name}</strong></p>

            <label className="field">
              Ficha de destino
              <select
                value={copyExerciseModal.targetPlanId ?? ''}
                onChange={(e) => {
                  const nextPlanId = Number(e.target.value) || null;
                  const nextDays = days.filter((day) => day.planId === nextPlanId).sort((a, b) => a.order - b.order);
                  setCopyExerciseModal((prev) => prev ? {
                    ...prev,
                    targetPlanId: nextPlanId,
                    targetDayId: nextDays[0]?.id ?? null,
                  } : prev);
                }}
              >
                <option value="">Selecione</option>
                {plans.map((plan) => (
                  <option key={plan.id} value={plan.id}>{plan.name}</option>
                ))}
              </select>
            </label>

            <label className="field">
              Dia de treino de destino
              <select
                value={copyExerciseModal.targetDayId ?? ''}
                onChange={(e) => setCopyExerciseModal((prev) => prev ? { ...prev, targetDayId: Number(e.target.value) || null } : prev)}
              >
                <option value="">Selecione</option>
                {availableCopyDays.map((day) => (
                  <option key={day.id} value={day.id}>{day.order}. {day.name}</option>
                ))}
              </select>
            </label>

            <div className="modal-actions">
              <button className="btn btn--secondary" onClick={() => setCopyExerciseModal(null)}>Cancelar</button>
              <button className="btn btn--primary" onClick={confirmCopyExercise}>Copiar</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal isOpen={!!duplicateDayModal} onClose={() => setDuplicateDayModal(null)} title="Duplicar treino">
        {duplicateDayModal && (
          <div className="form-grid">
            <p className="muted">Você pode duplicar este treino na mesma ficha ou em outra ficha.</p>

            <label className="field">
              Nome do treino duplicado
              <input
                value={duplicateDayModal.name}
                onChange={(e) => setDuplicateDayModal((prev) => prev ? { ...prev, name: e.target.value } : prev)}
              />
            </label>

            <label className="field">
              Ficha de destino
              <select
                value={duplicateDayModal.targetPlanId ?? ''}
                onChange={(e) => setDuplicateDayModal((prev) => prev ? { ...prev, targetPlanId: Number(e.target.value) || null } : prev)}
              >
                <option value="">Selecione</option>
                {plans.map((plan) => (
                  <option key={plan.id} value={plan.id}>{plan.name}</option>
                ))}
              </select>
            </label>

            <div className="modal-actions">
              <button className="btn btn--secondary" onClick={() => setDuplicateDayModal(null)}>Cancelar</button>
              <button className="btn btn--primary" onClick={confirmDuplicateDay}>Duplicar treino</button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete) return;
          if (confirmDelete.type === 'plan') await deletePlan(confirmDelete.id);
          if (confirmDelete.type === 'day') await deleteDay(confirmDelete.id);
          if (confirmDelete.type === 'exercise') await deleteExercise(confirmDelete.id);
        }}
        title="Confirmar exclusão"
        message="Essa ação não pode ser desfeita. Deseja continuar?"
        confirmLabel="Excluir"
        danger
      />
    </div>
  );
}
