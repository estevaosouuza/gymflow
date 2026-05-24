import type { BodyMeasurement } from '../types';
import type { Gender } from '../types';

export function calculateBMI(weightKg: number, heightCm: number): number {
  const heightM = heightCm / 100;
  return weightKg / (heightM * heightM);
}

export function getBMICategory(bmi: number): string {
  if (bmi < 18.5) return 'Abaixo do peso';
  if (bmi < 25) return 'Peso normal';
  if (bmi < 30) return 'Sobrepeso';
  if (bmi < 35) return 'Obesidade Grau I';
  if (bmi < 40) return 'Obesidade Grau II';
  return 'Obesidade Grau III';
}

export function calculateWaistHipRatio(waist: number, hip: number): number {
  return waist / hip;
}

export function getWaistHipCategory(ratio: number, isMale: boolean): string {
  if (isMale) {
    if (ratio < 0.9) return 'Baixo risco';
    if (ratio < 1.0) return 'Risco moderado';
    return 'Alto risco';
  } else {
    if (ratio < 0.8) return 'Baixo risco';
    if (ratio < 0.85) return 'Risco moderado';
    return 'Alto risco';
  }
}

export function getWaistHipCategoryByGender(ratio: number, gender: Gender): string {
  if (gender === 'male') return getWaistHipCategory(ratio, true);
  if (gender === 'female') return getWaistHipCategory(ratio, false);
  return 'Defina sexo no perfil para classificação';
}

export function getBodyFatCategory(bodyFat: number, gender: Gender): string {
  if (gender === 'male') {
    if (bodyFat < 6) return 'Muito baixo';
    if (bodyFat < 14) return 'Atletico';
    if (bodyFat < 18) return 'Bom';
    if (bodyFat < 25) return 'Media';
    return 'Elevado';
  }

  if (gender === 'female') {
    if (bodyFat < 14) return 'Muito baixo';
    if (bodyFat < 21) return 'Atletico';
    if (bodyFat < 25) return 'Bom';
    if (bodyFat < 32) return 'Media';
    return 'Elevado';
  }

  return 'Defina sexo no perfil para classificação';
}

export function estimateBodyFatNavy(input: {
  gender: Gender;
  heightCm?: number;
  neckCm?: number;
  waistCm?: number;
  hipCm?: number;
}): number | undefined {
  const { gender, heightCm, neckCm, waistCm, hipCm } = input;
  if (!heightCm || !neckCm || !waistCm) return undefined;

  if (gender === 'male') {
    const abdomenMinusNeck = waistCm - neckCm;
    if (abdomenMinusNeck <= 0) return undefined;

    const bodyFat =
      495 /
        (1.0324 -
          0.19077 * Math.log10(abdomenMinusNeck) +
          0.15456 * Math.log10(heightCm)) -
      450;
    return Number.isFinite(bodyFat) ? Math.max(2, Math.min(60, bodyFat)) : undefined;
  }

  if (gender === 'female') {
    if (!hipCm) return undefined;
    const sum = waistCm + hipCm - neckCm;
    if (sum <= 0) return undefined;

    const bodyFat =
      495 /
        (1.29579 -
          0.35004 * Math.log10(sum) +
          0.221 * Math.log10(heightCm)) -
      450;
    return Number.isFinite(bodyFat) ? Math.max(6, Math.min(70, bodyFat)) : undefined;
  }

  return undefined;
}

export function cmToInches(cm: number): number {
  return cm / 2.54;
}

export function inchesToCm(inches: number): number {
  return inches * 2.54;
}

export function kgToLbs(kg: number): number {
  return kg * 2.20462;
}

export function lbsToKg(lbs: number): number {
  return lbs / 2.20462;
}

export function formatSeconds(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function formatDuration(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  if (h > 0) return `${h}h ${m}min ${s}s`;
  if (m > 0) return `${m}min ${s}s`;
  return `${s}s`;
}

export interface MeasureDiff {
  field: string;
  label: string;
  current?: number;
  previous?: number;
  diff?: number;
}

export function getMeasureDiffs(current: BodyMeasurement, previous: BodyMeasurement): MeasureDiff[] {
  const fields: { field: keyof BodyMeasurement; label: string }[] = [
    { field: 'weight', label: 'Peso (kg)' },
    { field: 'neck', label: 'Pescoço' },
    { field: 'chest', label: 'Peitoral' },
    { field: 'rightArm', label: 'Braço Direito' },
    { field: 'leftArm', label: 'Braço Esquerdo' },
    { field: 'waist', label: 'Cintura' },
    { field: 'abdomen', label: 'Abdômen' },
    { field: 'hip', label: 'Quadril' },
    { field: 'rightThigh', label: 'Coxa Direita' },
    { field: 'leftThigh', label: 'Coxa Esquerda' },
    { field: 'rightCalf', label: 'Panturrilha Direita' },
    { field: 'leftCalf', label: 'Panturrilha Esquerda' },
    { field: 'bodyFat', label: 'Gordura (%)' },
  ];

  return fields.map(({ field, label }) => {
    const cur = current[field] as number | undefined;
    const prev = previous[field] as number | undefined;
    return {
      field,
      label,
      current: cur,
      previous: prev,
      diff: cur != null && prev != null ? cur - prev : undefined,
    };
  });
}

export function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatDateTimeShort(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getLoadTrend(previousLoad?: string, currentLoad?: string): 'progression' | 'regression' | 'maintenance' | 'changed' {
  if (!previousLoad && !currentLoad) return 'maintenance';
  if (previousLoad === currentLoad) return 'maintenance';

  const prev = previousLoad ? Number(previousLoad.replace(',', '.').replace(/[^0-9.\-]/g, '')) : NaN;
  const cur = currentLoad ? Number(currentLoad.replace(',', '.').replace(/[^0-9.\-]/g, '')) : NaN;
  if (!Number.isNaN(prev) && !Number.isNaN(cur)) {
    if (cur > prev) return 'progression';
    if (cur < prev) return 'regression';
    return 'maintenance';
  }
  return 'changed';
}

interface CalorieEstimateInput {
  weightKg?: number;
  gender?: Gender;
  durationSeconds: number;
  activeTimeSeconds: number;
  restTimeSeconds: number;
  intensity?: 'low' | 'moderate' | 'high';
}

export function estimateWorkoutCalories(input: CalorieEstimateInput): number {
  const {
    weightKg = 70,
    gender = 'prefer_not_to_say',
    durationSeconds,
    activeTimeSeconds,
    restTimeSeconds,
    intensity = 'moderate',
  } = input;

  const safeWeight = Math.max(35, Math.min(weightKg, 220));
  const durationHours = Math.max(durationSeconds / 3600, 0.05);

  const activeRatio = Math.max(0.25, Math.min(activeTimeSeconds / Math.max(durationSeconds, 1), 1));
  const restRatio = Math.max(0, Math.min(restTimeSeconds / Math.max(durationSeconds, 1), 0.75));

  const baseMetByIntensity: Record<'low' | 'moderate' | 'high', number> = {
    low: 4.5,
    moderate: 6.0,
    high: 8.0,
  };

  let met = baseMetByIntensity[intensity];
  met += (activeRatio - 0.5) * 2.4;
  met -= restRatio * 0.8;

  if (gender === 'male') met += 0.3;
  if (gender === 'female') met -= 0.1;

  met = Math.max(3.5, Math.min(met, 10));
  const calories = met * safeWeight * durationHours;
  return Math.max(1, Math.round(calories));
}
