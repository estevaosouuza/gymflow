import { useEffect, useState } from 'react';
import { db } from '../db/database';
import type { Gender, UserProfile } from '../types';
import { useAppContext } from '../contexts/AppContext';

interface ProfileForm {
  name: string;
  gender: Gender;
  birthDate: string;
  height: string;
  goal: string;
  notes: string;
}

const emptyForm: ProfileForm = {
  name: '',
  gender: 'prefer_not_to_say',
  birthDate: '',
  height: '',
  goal: '',
  notes: '',
};

export function ProfilePage() {
  const { showToast } = useAppContext();
  const [profileId, setProfileId] = useState<number | null>(null);
  const [form, setForm] = useState<ProfileForm>(emptyForm);

  useEffect(() => {
    db.profiles.toCollection().first().then((profile) => {
      if (!profile) return;
      setProfileId(profile.id ?? null);
      setForm({
        name: profile.name || '',
        gender: profile.gender,
        birthDate: profile.birthDate ? profile.birthDate.slice(0, 10) : '',
        height: profile.height ? String(profile.height) : '',
        goal: profile.goal || '',
        notes: profile.notes || '',
      });
    });
  }, []);

  async function save() {
    const now = new Date().toISOString();
    const payload: Omit<UserProfile, 'id'> = {
      name: form.name.trim(),
      gender: form.gender,
      birthDate: form.birthDate ? `${form.birthDate}T00:00:00.000Z` : undefined,
      height: form.height ? Number(form.height) : undefined,
      goal: form.goal.trim(),
      notes: form.notes.trim(),
      createdAt: now,
      updatedAt: now,
    };

    if (profileId) {
      await db.profiles.update(profileId, { ...payload, createdAt: (await db.profiles.get(profileId))?.createdAt ?? now });
      showToast('Perfil atualizado', 'success');
    } else {
      const id = await db.profiles.add(payload);
      setProfileId(id ?? null);
      showToast('Perfil salvo', 'success');
    }
  }

  return (
    <div className="page">
      <section className="card">
        <div className="section-head"><h2>Perfil do usuário</h2></div>
        <div className="form-grid">
          <label className="field">
            Nome
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>

          <div className="field-row">
            <label className="field">
              Gênero
              <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as Gender })}>
                <option value="male">Masculino</option>
                <option value="female">Feminino</option>
                <option value="other">Outro</option>
                <option value="prefer_not_to_say">Não informar</option>
              </select>
            </label>
            <label className="field">
              Data de nascimento
              <input type="date" value={form.birthDate} onChange={(e) => setForm({ ...form, birthDate: e.target.value })} />
            </label>
            <label className="field">
              Altura
              <input value={form.height} onChange={(e) => setForm({ ...form, height: e.target.value })} placeholder="cm" />
            </label>
          </div>

          <label className="field">
            Objetivo
            <input value={form.goal} onChange={(e) => setForm({ ...form, goal: e.target.value })} placeholder="Ex: hipertrofia, emagrecimento" />
          </label>

          <label className="field">
            Observações
            <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </label>

          <button className="btn btn--primary" onClick={save}>Salvar perfil</button>
        </div>
      </section>
    </div>
  );
}
