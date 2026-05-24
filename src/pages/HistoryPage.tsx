import { useEffect, useMemo, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { db } from '../db/database';
import type { WorkoutHistory, WorkoutPlan } from '../types';
import { formatDateTimeShort, formatDuration } from '../utils/calculations';
import { useAppContext } from '../contexts/AppContext';

export function HistoryPage() {
  const { showToast } = useAppContext();
  const [history, setHistory] = useState<WorkoutHistory[]>([]);
  const [plans, setPlans] = useState<WorkoutPlan[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<number | 'all'>('all');
  const [dateFilter, setDateFilter] = useState('');

  async function loadData() {
    const [historyData, plansData] = await Promise.all([
      db.history.orderBy('date').reverse().toArray(),
      db.plans.orderBy('name').toArray(),
    ]);
    setHistory(historyData);
    setPlans(plansData);
  }

  useEffect(() => {
    loadData();
  }, []);

  const filtered = useMemo(() => {
    return history.filter((h) => {
      const planMatch = selectedPlanId === 'all' ? true : h.planId === selectedPlanId;
      const dateMatch = dateFilter ? h.date.startsWith(dateFilter) : true;
      return planMatch && dateMatch;
    });
  }, [history, selectedPlanId, dateFilter]);

  async function deleteRecord(id: number) {
    await db.history.delete(id);
    showToast('Registro excluído', 'success');
    await loadData();
  }

  function getEstimatedCalories(historyItem: WorkoutHistory): number {
    const saved = historyItem.estimatedCalories ?? historyItem.workoutSummary?.estimatedCalories;
    if (typeof saved === 'number' && saved > 0) {
      return Math.round(saved);
    }

    // Fallback para registros antigos: estimativa moderada de 6 kcal por minuto.
    const fallback = Math.round((historyItem.durationSeconds / 60) * 6);
    return Math.max(fallback, 1);
  }

  function getTrendLabel(trend: 'progression' | 'regression' | 'maintenance' | 'changed'): string {
    if (trend === 'progression') return 'progressão';
    if (trend === 'regression') return 'regressão';
    if (trend === 'maintenance') return 'manutenção';
    return 'alterado';
  }

  async function shareHistoryImage(item: WorkoutHistory) {
    const estimatedCalories = getEstimatedCalories(item);
    const completedExercises = item.workoutSummary?.completedExercises ?? 0;
    const pendingCount = (item.workoutSummary?.pendingExercises ?? 0) + (item.workoutSummary?.skippedExercises ?? 0);
    const durationLabel = formatDuration(item.durationSeconds);

    const rowsFromSnapshots = (item.exerciseSnapshots ?? []).slice(0, 7).map((exercise, index) => ({
      order: index + 1,
      name: exercise.exerciseName.toUpperCase(),
      prescription: `${exercise.totalSets}x${exercise.plannedReps}`,
    }));

    const rowsFromSets = item.completedSets.slice(0, 7).map((set, index) => ({
      order: index + 1,
      name: set.exerciseName.toUpperCase(),
      prescription: `S${set.setNumber}`,
    }));

    const exerciseRows = rowsFromSnapshots.length ? rowsFromSnapshots : rowsFromSets;

    const dataUrl = createHistoryShareImageDataUrl({
      title: 'Treino do dia',
      subtitle: `${item.planName} - ${item.dayName}`,
      dateLabel: formatDateTimeShort(item.date),
      durationLabel,
      objectiveLabel: 'Forca e consistencia',
      focusLabel: item.dayName,
      completedExercises,
      pendingCount,
      estimatedCalories,
      phrase: 'Consistencia gera resultado',
      exerciseRows,
    });

    if (!dataUrl) {
      showToast('Não foi possível gerar a imagem', 'error');
      return;
    }

    if (Capacitor.isNativePlatform()) {
      const base64Data = dataUrl.split(',')[1];
      const fileName = `historico-treino-${Date.now()}.png`;
      await Filesystem.writeFile({
        path: fileName,
        data: base64Data,
        directory: Directory.Documents,
      });
      const uri = await Filesystem.getUri({ path: fileName, directory: Directory.Documents });
      await Share.share({
        title: 'Resumo do treino',
        text: 'Confira meu treino salvo no histórico do Gym Flow',
        url: uri.uri,
        dialogTitle: 'Compartilhar treino',
      });
      return;
    }

    const blob = dataUrlToBlob(dataUrl);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `historico-${new Date(item.date).toISOString().slice(0, 10)}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="page">
      <section className="card">
        <div className="section-head">
          <h2>Filtros</h2>
        </div>
        <div className="field-row">
          <label className="field">
            Ficha
            <select
              value={selectedPlanId}
              onChange={(e) => setSelectedPlanId(e.target.value === 'all' ? 'all' : Number(e.target.value))}
            >
              <option value="all">Todas</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Data
            <input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} />
          </label>
        </div>
      </section>

      <section className="card">
        <div className="section-head">
          <h2>Treinos realizados</h2>
          <span className="badge">{filtered.length}</span>
        </div>

        <div className="list-cards">
          {filtered.map((item) => {
            const pendingCount = (item.workoutSummary?.pendingExercises ?? 0) + (item.workoutSummary?.skippedExercises ?? 0);
            const estimatedCalories = getEstimatedCalories(item);

            return (
              <details key={item.id} className="details-card">
                <summary>
                  <div>
                    <div className="list-card__title">{item.planName} • {item.dayName}</div>
                    <div className="list-card__desc">
                      {formatDateTimeShort(item.date)} • {formatDuration(item.durationSeconds)} • {item.completedSets.length} séries
                    </div>
                    <div className="history-summary-line">
                      <span className="history-summary-chip">Concluídos: {item.workoutSummary?.completedExercises ?? 0}</span>
                      <span className="history-summary-chip">Pendentes: {pendingCount}</span>
                      <span className="history-summary-chip history-summary-chip--accent">{estimatedCalories} kcal</span>
                    </div>
                  </div>
                </summary>

                <div className="details-content">
                  {item.completedSets.map((set, idx) => (
                    <div key={`${set.exerciseId}-${idx}`} className="mini-row">
                      <span>{set.exerciseName} - Série {set.setNumber}</span>
                      <span>{set.reps || '-'} reps • {set.load || '-'} carga</span>
                    </div>
                  ))}

                  {!!item.loadChanges?.length && (
                    <>
                      <p className="muted">Mudanças de carga</p>
                      {item.loadChanges.map((change) => (
                        <div key={change.exerciseId} className="mini-row">
                          <span>{change.exerciseName}</span>
                          <span>{change.previousLoad || '-'} → {change.currentLoad || '-'} ({getTrendLabel(change.trend)})</span>
                        </div>
                      ))}
                    </>
                  )}

                  <div className="row-actions mt-sm">
                    <button className="btn btn--primary" onClick={() => void shareHistoryImage(item)}>Compartilhar imagem</button>
                    <button className="btn btn--danger" onClick={() => deleteRecord(item.id!)}>Excluir registro</button>
                  </div>
                </div>
              </details>
            );
          })}
          {!filtered.length && <p className="muted">Nenhum treino encontrado.</p>}
        </div>
      </section>
    </div>
  );
}

function createHistoryShareImageDataUrl(params: {
  title: string;
  subtitle: string;
  dateLabel: string;
  durationLabel: string;
  objectiveLabel: string;
  focusLabel: string;
  completedExercises: number;
  pendingCount: number;
  estimatedCalories: number;
  phrase: string;
  exerciseRows: Array<{ order: number; name: string; prescription: string }>;
}): string {
  try {
    const fallbackRows = [{ order: 1, name: 'TREINO SALVO', prescription: `${params.completedExercises}x` }];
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
    drawTextWithEllipsis(ctx, `${params.dateLabel.toUpperCase()}  •  HISTORICO`, 88, subtitleBottomY + 38, 900);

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
    ctx.fillText('HISTORICO PREMIUM', 124, 508);

    ctx.fillStyle = white;
    ctx.font = '700 72px Space Grotesk, Barlow, sans-serif';
    ctx.fillText('RESULTADO', 124, 578);
    ctx.fillStyle = lime;
    ctx.fillText('SALVO', 468, 578);

    ctx.fillStyle = 'rgba(248,250,252,0.88)';
    ctx.font = '600 30px Barlow, sans-serif';
    drawTextWithEllipsis(ctx, `${params.completedExercises} EXERCICIOS CONCLUIDOS  •  ${Math.max(0, Math.round(params.estimatedCalories))} KCAL`, 124, 620, 820);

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
    drawWrappedText(ctx, params.objectiveLabel.toUpperCase(), 428, 806, 236, 27, 3);
    ctx.font = '700 24px Space Grotesk, Barlow, sans-serif';
    drawWrappedText(ctx, params.focusLabel.toUpperCase(), 739, 806, 236, 27, 3);

    ctx.fillStyle = 'rgba(255,255,255,0.84)';
    ctx.font = '500 30px Barlow, sans-serif';
    ctx.fillText(`${params.completedExercises} concluidos`, 116, 892);
    ctx.fillText(`${Math.max(0, Math.round(params.estimatedCalories))} kcal`, 428, 892);
    ctx.fillText(`${params.pendingCount} pendentes`, 739, 892);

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
    ctx.fillText('@gymflow.app  •  compartilhe sua evolucao', 124, footerY + 204);

    return canvas.toDataURL('image/png');
  } catch (error) {
    console.error('Erro ao gerar imagem do histórico:', error);
    return '';
  }
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [meta, base64] = dataUrl.split(',');
  const mimeMatch = /data:(.*?);base64/.exec(meta);
  const mime = mimeMatch?.[1] ?? 'image/png';
  const binary = atob(base64);
  const length = binary.length;
  const bytes = new Uint8Array(length);

  for (let i = 0; i < length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }

  return new Blob([bytes], { type: mime });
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
