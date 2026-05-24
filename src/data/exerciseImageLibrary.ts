export interface ExerciseImageOption {
  key: string;
  label: string;
  fileName: string;
  dataUrl: string;
}

const EXERCISE_IMAGE_FILE_NAMES = [
  'Abdominal infra.png',
  'Abdução.png',
  'Adução.png',
  'Afundo.png',
  'Agachamento Goblet com halter.png',
  'Agachamento Hack.png',
  'Agachamento Livre.png',
  'Agachamento Sumô.png',
  'Agachamento Smith.png',
  'Banco Romano.png',
  'Biceps Polia.png',
  'Bicicleta.png',
  'Búlgaro.png',
  'Cadeira Extensora.png',
  'Cadeira Flexora.png',
  'Crucifixo Voador.png',
  'Desenvolvimento de ombro sentado com halter.png',
  'Elevação de quadril na máquina.png',
  'Encolhimento de ombros.png',
  'Esteira.png',
  'Facepull na polia.png',
  'Glúteo coice na polia.png',
  'Leg Press.png',
  'Levantamento terra romeno com halter.png',
  'Mesa Flexora.png',
  'Panturrilha em pé.png',
  'Panturrilha sentado máquina.png',
  'Polichinelo.png',
  'Prancha lateral.png',
  'Prancha.png',
  'PullDown.png',
  'Pulley frontal alto pegada fechada.png',
  'Pulley Frontal.png',
  'Puxada Alta Costas.png',
  'Puxada Alta frente Fechado.png',
  'Puxada Alta frente.png',
  'Remada baixa máquina.png',
  'Remada curvada.png',
  'Remada unilateral.png',
  'Removada unilateral Polia.png',
  'Rosca com halters.png',
  'Rosca direta com barra W.png',
  'Rosca inversa polia.png',
  'Stiff.png',
  'Supino Inclinado.png',
  'Supino máquina ou halter.png',
  'Supino vertical na maquina.png',
  'Terra romeno.png',
  'Triceps banco.png',
  'Triceps coice.png',
  'Triceps polia alta.png',
  'Triceps polia com Barra.png',
  'Triceps polia corda.png',
  'Triceps testa.png',
];

function formatLabel(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '').trim();
}

function toKey(fileName: string): string {
  return fileName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function toPublicUrl(fileName: string): string {
  return `/exercise-images/${encodeURIComponent(fileName)}`;
}

export const EXERCISE_IMAGE_LIBRARY: ExerciseImageOption[] = EXERCISE_IMAGE_FILE_NAMES.map((fileName) => ({
  key: toKey(fileName),
  label: formatLabel(fileName),
  fileName,
  dataUrl: toPublicUrl(fileName),
}));

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function findBestImageByExerciseName(exerciseName: string): ExerciseImageOption | undefined {
  const target = normalizeText(exerciseName);
  if (!target) return undefined;

  let best: { score: number; option: ExerciseImageOption } | undefined;
  for (const option of EXERCISE_IMAGE_LIBRARY) {
    const normalizedLabel = normalizeText(option.label);
    const normalizedFileName = normalizeText(option.fileName.replace(/\.[^.]+$/, ''));
    let score = 0;

    if (target === normalizedLabel || target === normalizedFileName) {
      score = 100;
    } else {
      if (target.includes(normalizedLabel) || normalizedLabel.includes(target)) score += 70;
      if (target.includes(normalizedFileName) || normalizedFileName.includes(target)) score += 60;

      const targetWords = target.split(' ').filter(Boolean);
      const labelWords = new Set(normalizedLabel.split(' ').filter(Boolean));
      const fileWords = new Set(normalizedFileName.split(' ').filter(Boolean));

      for (const word of targetWords) {
        if (labelWords.has(word)) score += 8;
        if (fileWords.has(word)) score += 6;
      }
    }

    if (score > 0 && (!best || score > best.score)) {
      best = { score, option };
    }
  }

  return best?.option;
}

export function toOptionalExerciseNameFromImage(option: ExerciseImageOption): string {
  const withoutExt = option.fileName.replace(/\.[^.]+$/, '');
  return withoutExt.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
}
