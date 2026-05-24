import { useEffect, useMemo, useState } from 'react';
import { db } from '../db/database';
import type { BodyMeasurement, Gender, UserProfile } from '../types';
import {
  calculateBMI,
  estimateBodyFatNavy,
  calculateWaistHipRatio,
  formatDate,
  getBodyFatCategory,
  getBMICategory,
  getMeasureDiffs,
  getWaistHipCategoryByGender,
} from '../utils/calculations';
import { useAppContext } from '../contexts/AppContext';

interface MeasurementForm {
  date: string;
  weight: string;
  height: string;
  neck: string;
  shoulders: string;
  chest: string;
  rightArm: string;
  leftArm: string;
  waist: string;
  abdomen: string;
  hip: string;
  rightThigh: string;
  leftThigh: string;
  rightCalf: string;
  leftCalf: string;
  bodyFat: string;
  notes: string;
}

const emptyForm: MeasurementForm = {
  date: new Date().toISOString().slice(0, 10),
  weight: '',
  height: '',
  neck: '',
  shoulders: '',
  chest: '',
  rightArm: '',
  leftArm: '',
  waist: '',
  abdomen: '',
  hip: '',
  rightThigh: '',
  leftThigh: '',
  rightCalf: '',
  leftCalf: '',
  bodyFat: '',
  notes: '',
};

const EDIT_WINDOW_HOURS = 24;
const EDIT_WINDOW_MS = EDIT_WINDOW_HOURS * 60 * 60 * 1000;

function toNumber(v: string): number | undefined {
  const n = Number(v.replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function toInput(v?: number): string {
  return v == null ? '' : String(v);
}

function measurementToForm(m: BodyMeasurement): MeasurementForm {
  return {
    date: m.date.slice(0, 10),
    weight: toInput(m.weight),
    height: toInput(m.height),
    neck: toInput(m.neck),
    shoulders: toInput(m.shoulders),
    chest: toInput(m.chest),
    rightArm: toInput(m.rightArm),
    leftArm: toInput(m.leftArm),
    waist: toInput(m.waist),
    abdomen: toInput(m.abdomen),
    hip: toInput(m.hip),
    rightThigh: toInput(m.rightThigh),
    leftThigh: toInput(m.leftThigh),
    rightCalf: toInput(m.rightCalf),
    leftCalf: toInput(m.leftCalf),
    bodyFat: toInput(m.bodyFat),
    notes: m.notes ?? '',
  };
}

function canEditMeasurement(m: BodyMeasurement): boolean {
  const refDate = m.createdAt || m.date;
  const createdAtTs = new Date(refDate).getTime();
  if (!Number.isFinite(createdAtTs)) return false;

  const elapsed = Date.now() - createdAtTs;
  return elapsed >= 0 && elapsed <= EDIT_WINDOW_MS;
}

export function MeasurementsPage() {
  const { settings, showToast } = useAppContext();
  const [items, setItems] = useState<BodyMeasurement[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [showGuideImage, setShowGuideImage] = useState(true);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<MeasurementForm>(emptyForm);

  async function loadData() {
    const data = await db.measurements.orderBy('date').reverse().toArray();
    setItems(data);
    const profileData = await db.profiles.toCollection().first();
    setProfile(profileData ?? null);
  }

  useEffect(() => {
    loadData();
  }, []);

  async function saveMeasurement() {
    const recordBase = {
      date: `${form.date}T12:00:00.000Z`,
      weight: toNumber(form.weight),
      height: toNumber(form.height),
      neck: toNumber(form.neck),
      shoulders: toNumber(form.shoulders),
      chest: toNumber(form.chest),
      rightArm: toNumber(form.rightArm),
      leftArm: toNumber(form.leftArm),
      waist: toNumber(form.waist),
      abdomen: toNumber(form.abdomen),
      hip: toNumber(form.hip),
      rightThigh: toNumber(form.rightThigh),
      leftThigh: toNumber(form.leftThigh),
      rightCalf: toNumber(form.rightCalf),
      leftCalf: toNumber(form.leftCalf),
      bodyFat: toNumber(form.bodyFat),
      notes: form.notes.trim(),
    };

    if (editingId != null) {
      const current = await db.measurements.get(editingId);
      if (!current) {
        showToast('Medição não encontrada', 'error');
        setEditingId(null);
        return;
      }

      if (!canEditMeasurement(current)) {
        showToast('Esta medição só pode ser editada até 24h após o registro', 'warning');
        setEditingId(null);
        setForm(emptyForm);
        return;
      }

      await db.measurements.update(editingId, {
        ...recordBase,
        createdAt: current.createdAt,
      });
      showToast('Medição atualizada', 'success');
    } else {
      await db.measurements.add({
        ...recordBase,
        createdAt: new Date().toISOString(),
      });
      showToast('Medida registrada', 'success');
    }

    setEditingId(null);
    setForm(emptyForm);
    await loadData();
  }

  function startEdit(m: BodyMeasurement) {
    if (!m.id) return;
    if (!canEditMeasurement(m)) {
      showToast('Janela de edição de 24h já expirou para esta medição', 'warning');
      return;
    }

    setEditingId(m.id);
    setForm(measurementToForm(m));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyForm);
  }

  async function remove(id: number) {
    await db.measurements.delete(id);
    showToast('Medição excluída', 'success');
    await loadData();
  }

  const latest = items[0];
  const previous = items[1];

  const bmi = useMemo(() => {
    if (!latest?.weight || !latest?.height) return null;
    const value = calculateBMI(latest.weight, latest.height);
    return { value, category: getBMICategory(value) };
  }, [latest]);

  const waistHip = useMemo(() => {
    if (!latest?.waist || !latest?.hip) return null;
    return calculateWaistHipRatio(latest.waist, latest.hip);
  }, [latest]);

  const profileGender: Gender = profile?.gender ?? 'prefer_not_to_say';

  const waistHipCategory = useMemo(() => {
    if (!waistHip) return null;
    return getWaistHipCategoryByGender(waistHip, profileGender);
  }, [waistHip, profileGender]);

  const bodyFatResult = useMemo(() => {
    if (!latest) return null;

    const measured = latest.bodyFat;
    if (measured != null) {
      return {
        value: measured,
        source: 'Informado',
        category: getBodyFatCategory(measured, profileGender),
      };
    }

    const estimated = estimateBodyFatNavy({
      gender: profileGender,
      heightCm: latest.height,
      neckCm: latest.neck,
      waistCm: latest.waist,
      hipCm: latest.hip,
    });

    if (estimated == null) return null;
    return {
      value: estimated,
      source: 'Estimado',
      category: getBodyFatCategory(estimated, profileGender),
    };
  }, [latest, profileGender]);

  const diffs = useMemo(() => {
    if (!latest || !previous) return [];
    return getMeasureDiffs(latest, previous).filter((d) => d.diff != null);
  }, [latest, previous]);

  return (
    <div className="page">
      <section className="card">
        <div className="section-head"><h2>Guia de medição</h2></div>
        <p className="muted">Use este guia para padronizar os pontos de medida e melhorar a precisão do histórico.</p>
        {showGuideImage ? (
          <img
            className="measurement-guide-image"
            src="/measurement-guide.png"
            alt="Guia de medição corporal masculino e feminino com pontos de pescoço, ombro, braço, abdômen, cintura, quadril, coxa e panturrilha"
            loading="lazy"
            onError={() => setShowGuideImage(false)}
          />
        ) : (
          <p className="muted">Guia indisponível no momento. Adicione o arquivo em public/measurement-guide.png.</p>
        )}
      </section>

      <section className="card">
        <div className="section-head">
          <h2>{editingId != null ? 'Editar medição' : 'Registrar nova medição'}</h2>
          {editingId != null && <span className="badge">Edição ativa</span>}
        </div>
        <p className="muted">Medições podem ser editadas por até 24h após o registro.</p>
        <div className="form-grid">
          <div className="field-row">
            <label className="field">Data<input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
            <label className="field">Peso ({settings.weightUnit})<input value={form.weight} onChange={(e) => setForm({ ...form, weight: e.target.value })} /></label>
            <label className="field">Altura ({settings.measureUnit})<input value={form.height} onChange={(e) => setForm({ ...form, height: e.target.value })} /></label>
            <label className="field">Gordura (%)<input value={form.bodyFat} onChange={(e) => setForm({ ...form, bodyFat: e.target.value })} /></label>
          </div>

          <div className="field-row">
            <label className="field">Pescoço<input value={form.neck} onChange={(e) => setForm({ ...form, neck: e.target.value })} /></label>
            <label className="field">Ombros<input value={form.shoulders} onChange={(e) => setForm({ ...form, shoulders: e.target.value })} /></label>
            <label className="field">Peitoral<input value={form.chest} onChange={(e) => setForm({ ...form, chest: e.target.value })} /></label>
            <label className="field">Braço D<input value={form.rightArm} onChange={(e) => setForm({ ...form, rightArm: e.target.value })} /></label>
            <label className="field">Braço E<input value={form.leftArm} onChange={(e) => setForm({ ...form, leftArm: e.target.value })} /></label>
          </div>

          <div className="field-row">
            <label className="field">Cintura<input value={form.waist} onChange={(e) => setForm({ ...form, waist: e.target.value })} /></label>
            <label className="field">Abdômen<input value={form.abdomen} onChange={(e) => setForm({ ...form, abdomen: e.target.value })} /></label>
            <label className="field">Quadril<input value={form.hip} onChange={(e) => setForm({ ...form, hip: e.target.value })} /></label>
            <label className="field">Coxa D<input value={form.rightThigh} onChange={(e) => setForm({ ...form, rightThigh: e.target.value })} /></label>
            <label className="field">Coxa E<input value={form.leftThigh} onChange={(e) => setForm({ ...form, leftThigh: e.target.value })} /></label>
            <label className="field">Panturrilha D<input value={form.rightCalf} onChange={(e) => setForm({ ...form, rightCalf: e.target.value })} /></label>
            <label className="field">Panturrilha E<input value={form.leftCalf} onChange={(e) => setForm({ ...form, leftCalf: e.target.value })} /></label>
          </div>

          <label className="field">Observações<textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></label>
          <div className="row-actions wrap">
            <button className="btn btn--primary" onClick={saveMeasurement}>
              {editingId != null ? 'Salvar alterações' : 'Salvar medição'}
            </button>
            {editingId != null && (
              <button className="btn btn--secondary" onClick={cancelEdit}>Cancelar edição</button>
            )}
          </div>
        </div>
      </section>

      <section className="card">
        <div className="section-head"><h2>Estimativas de evolução</h2></div>
        <p className="disclaimer">Esses cálculos são estimativas e não substituem avaliação médica.</p>
        <p className="muted">IMC usa referência geral para adultos; RCQ e gordura corporal usam faixas específicas por sexo do perfil.</p>

        <div className="stats-row">
          <div className="stat-card">
            <div className="stat-card__label">IMC</div>
            <div className="stat-card__value">{bmi ? bmi.value.toFixed(1) : '—'}</div>
            <div className="muted">{bmi?.category ?? 'Sem dados'}</div>
          </div>
          <div className="stat-card">
            <div className="stat-card__label">Relação Cintura/Quadril</div>
            <div className="stat-card__value">{waistHip ? waistHip.toFixed(2) : '—'}</div>
            <div className="muted">{waistHipCategory ?? 'última medição'}</div>
          </div>
          <div className="stat-card">
            <div className="stat-card__label">Gordura corporal</div>
            <div className="stat-card__value">{bodyFatResult ? `${bodyFatResult.value.toFixed(1)}%` : '—'}</div>
            <div className="muted">
              {bodyFatResult ? `${bodyFatResult.source} • ${bodyFatResult.category}` : 'sem dados suficientes'}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-card__label">Diferença de peso</div>
            <div className="stat-card__value">
              {latest?.weight != null && previous?.weight != null ? `${(latest.weight - previous.weight).toFixed(1)}` : '—'}
            </div>
            <div className="muted">comparado à anterior</div>
          </div>
        </div>

        <div className="list-cards">
          {diffs.map((d) => (
            <div key={d.field} className="mini-row">
              <span>{d.label}</span>
              <strong className={d.diff! >= 0 ? 'up' : 'down'}>{d.diff! > 0 ? '+' : ''}{d.diff!.toFixed(1)}</strong>
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        <div className="section-head"><h2>Histórico de medidas</h2></div>
        <p className="muted">Use editar em até 24h para corrigir dados informados incorretamente.</p>
        <div className="list-cards">
          {items.map((m) => (
            <div key={m.id} className="list-card">
              <div className="list-card__main no-button">
                <div className="list-card__title">{formatDate(m.date)}</div>
                <div className="list-card__desc">Peso: {m.weight ?? '-'} • Cintura: {m.waist ?? '-'} • Quadril: {m.hip ?? '-'}</div>
              </div>
              <div className="list-card__actions">
                {canEditMeasurement(m) && (
                  <button className="icon-btn" title="Editar medição" onClick={() => startEdit(m)}>✏️</button>
                )}
                <button className="icon-btn danger" onClick={() => remove(m.id!)}>🗑</button>
              </div>
            </div>
          ))}
          {!items.length && <p className="muted">Sem medições cadastradas.</p>}
        </div>
      </section>
    </div>
  );
}
