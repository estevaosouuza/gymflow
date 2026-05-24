import { useEffect, useMemo, useState } from 'react';
import { db } from '../db/database';
import { DEFAULT_LIBRARY_EXERCISES } from '../db/defaultData';
import type { ExerciseType, LibraryExercise, MuscleGroup } from '../types';
import { EXERCISE_TYPE_LABELS, MUSCLE_GROUP_LABELS } from '../types';
import { useAppContext } from '../contexts/AppContext';
import { Modal } from '../components/common/Modal';

interface FormState {
  name: string;
  muscleGroup: MuscleGroup;
  type: ExerciseType;
  description: string;
  equipment: string;
  notes: string;
}

const emptyForm: FormState = {
  name: '',
  muscleGroup: 'chest',
  type: 'strength',
  description: '',
  equipment: '',
  notes: '',
};

export function LibraryPage() {
  const { showToast } = useAppContext();
  const [items, setItems] = useState<LibraryExercise[]>([]);
  const [query, setQuery] = useState('');
  const [isModalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<LibraryExercise | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);

  async function load() {
    const data = await db.library.orderBy('name').toArray();
    setItems(data);
  }

  useEffect(() => {
    load();
  }, []);

  async function seedLibrary() {
    const count = await db.library.count();
    if (count > 0) {
      showToast('Biblioteca já possui itens', 'info');
      return;
    }

    await db.library.bulkAdd(DEFAULT_LIBRARY_EXERCISES);
    showToast('Biblioteca inicial carregada', 'success');
    await load();
  }

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setModalOpen(true);
  }

  function openEdit(item: LibraryExercise) {
    setEditing(item);
    setForm({
      name: item.name,
      muscleGroup: item.muscleGroup,
      type: item.type,
      description: item.description || '',
      equipment: item.equipment || '',
      notes: item.notes || '',
    });
    setModalOpen(true);
  }

  async function save() {
    if (!form.name.trim()) return showToast('Informe o nome do exercício', 'warning');
    const ts = new Date().toISOString();

    const payload = {
      name: form.name.trim(),
      muscleGroup: form.muscleGroup,
      type: form.type,
      description: form.description.trim(),
      equipment: form.equipment.trim(),
      notes: form.notes.trim(),
      createdAt: ts,
      updatedAt: ts,
    };

    if (editing?.id) {
      await db.library.update(editing.id, {
        ...payload,
        createdAt: editing.createdAt,
      });
      showToast('Exercício atualizado', 'success');
    } else {
      await db.library.add(payload);
      showToast('Exercício adicionado', 'success');
    }

    setModalOpen(false);
    await load();
  }

  async function remove(id: number) {
    await db.library.delete(id);
    showToast('Exercício removido', 'success');
    await load();
  }

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    if (!q) return items;
    return items.filter((i) =>
      [i.name, i.description, i.equipment, MUSCLE_GROUP_LABELS[i.muscleGroup], EXERCISE_TYPE_LABELS[i.type]]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [items, query]);

  return (
    <div className="page">
      <section className="card">
        <div className="section-head">
          <h2>Biblioteca local</h2>
          <div className="row-actions">
            <button className="btn btn--secondary" onClick={seedLibrary}>Popular padrão</button>
            <button className="btn btn--primary" onClick={openCreate}>+ Novo exercício</button>
          </div>
        </div>

        <label className="field">
          Buscar
          <input placeholder="Nome, grupo muscular, tipo..." value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>

        <div className="list-cards">
          {filtered.map((item) => (
            <details key={item.id} className="details-card">
              <summary>
                <div>
                  <div className="list-card__title">{item.name}</div>
                  <div className="list-card__desc">{MUSCLE_GROUP_LABELS[item.muscleGroup]} • {EXERCISE_TYPE_LABELS[item.type]}</div>
                </div>
              </summary>
              <div className="details-content">
                {item.description && <p><strong>Descrição:</strong> {item.description}</p>}
                {item.equipment && <p><strong>Equipamento:</strong> {item.equipment}</p>}
                {item.notes && <p><strong>Observações:</strong> {item.notes}</p>}
                <div className="row-actions mt-sm">
                  <button className="btn btn--secondary" onClick={() => openEdit(item)}>Editar</button>
                  <button className="btn btn--danger" onClick={() => remove(item.id!)}>Excluir</button>
                </div>
              </div>
            </details>
          ))}
          {!filtered.length && <p className="muted">Nenhum exercício encontrado.</p>}
        </div>
      </section>

      <Modal isOpen={isModalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar exercício' : 'Novo exercício'}>
        <div className="form-grid">
          <label className="field">Nome<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <div className="field-row">
            <label className="field">
              Grupo muscular
              <select value={form.muscleGroup} onChange={(e) => setForm({ ...form, muscleGroup: e.target.value as MuscleGroup })}>
                {Object.entries(MUSCLE_GROUP_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label className="field">
              Tipo
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as ExerciseType })}>
                {Object.entries(EXERCISE_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
          </div>
          <label className="field">Descrição<textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
          <label className="field">Equipamento<textarea value={form.equipment} onChange={(e) => setForm({ ...form, equipment: e.target.value })} /></label>
          <label className="field">Observações<textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></label>
          <div className="modal-actions">
            <button className="btn btn--secondary" onClick={() => setModalOpen(false)}>Cancelar</button>
            <button className="btn btn--primary" onClick={save}>Salvar</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
