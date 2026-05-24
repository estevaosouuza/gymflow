import { useRef } from 'react';
import { useAppContext } from '../contexts/AppContext';
import { clearAllData, exportAndDownload, importData, parseImportFile } from '../utils/exportImport';
import type { ExportData, MeasureUnit, Theme, WeightUnit } from '../types';
import { playTestSound } from '../utils/audio';
import { requestNotificationPermission, testVibration } from '../utils/notifications';

export function SettingsPage() {
  const { settings, updateSettings, showToast } = useAppContext();
  const fileRef = useRef<HTMLInputElement | null>(null);

  async function handleRequestNotifications() {
    const permission = await requestNotificationPermission();
    if (permission === 'granted') {
      showToast('Notificações habilitadas', 'success');
    } else {
      showToast('Permissão de notificações negada', 'warning');
    }
  }

  async function handleImport(mode: 'replace' | 'merge') {
    const file = fileRef.current?.files?.[0];
    if (!file) return showToast('Selecione um arquivo JSON', 'warning');

    try {
      const data = await parseImportFile(file) as ExportData;
      await importData(data, mode);
      showToast('Importação concluída com sucesso', 'success');
      window.location.reload();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao importar';
      showToast(msg, 'error');
    }
  }

  async function handleClearAll() {
    const ok = window.confirm('Tem certeza que deseja apagar todos os dados locais?');
    if (!ok) return;
    await clearAllData();
    showToast('Todos os dados foram apagados', 'success');
    window.location.reload();
  }

  return (
    <div className="page">
      <section className="card">
        <div className="section-head"><h2>Preferências de treino</h2></div>

        <div className="form-grid">
          <label className="field">
            Descanso padrão (segundos)
            <input
              type="number"
              min={0}
              value={settings.defaultRestSeconds}
              onChange={(e) => updateSettings({ defaultRestSeconds: Number(e.target.value) || 0 })}
            />
          </label>

          <div className="field-row">
            <label className="field">
              Unidade de peso
              <select value={settings.weightUnit} onChange={(e) => updateSettings({ weightUnit: e.target.value as WeightUnit })}>
                <option value="kg">kg</option>
                <option value="lb">lb</option>
              </select>
            </label>

            <label className="field">
              Unidade de medida
              <select value={settings.measureUnit} onChange={(e) => updateSettings({ measureUnit: e.target.value as MeasureUnit })}>
                <option value="cm">cm</option>
                <option value="in">in</option>
              </select>
            </label>

            <label className="field">
              Tema
              <select value={settings.theme} onChange={(e) => updateSettings({ theme: e.target.value as Theme })}>
                <option value="light">Claro</option>
                <option value="dark">Escuro</option>
                <option value="system">Sistema</option>
              </select>
            </label>
          </div>

          <div className="field-row">
            <label className="inline-field">
              <input checked={settings.soundEnabled} type="checkbox" onChange={(e) => updateSettings({ soundEnabled: e.target.checked })} />
              Som ligado
            </label>
            <label className="inline-field">
              <input checked={settings.vibrationEnabled} type="checkbox" onChange={(e) => updateSettings({ vibrationEnabled: e.target.checked })} />
              Vibração ligada
            </label>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="section-head"><h2>Teste de alertas</h2></div>
        <p className="muted">Teste som e vibração antes do treino.</p>
        <div className="row-actions wrap mt-sm">
          <button className="btn btn--secondary" onClick={() => playTestSound()}>Testar som</button>
          <button className="btn btn--secondary" onClick={() => testVibration()}>Testar vibração</button>
          <button className="btn btn--secondary" onClick={handleRequestNotifications}>Ativar notificações</button>
        </div>
      </section>

      <section className="card">
        <div className="section-head"><h2>Backup local</h2></div>
        <div className="row-actions wrap">
          <button className="btn btn--primary" onClick={exportAndDownload}>Exportar JSON</button>
          <input ref={fileRef} type="file" accept="application/json" />
          <button className="btn btn--secondary" onClick={() => handleImport('merge')}>Importar e mesclar</button>
          <button className="btn btn--secondary" onClick={() => handleImport('replace')}>Importar e substituir</button>
        </div>
      </section>

      <section className="card">
        <div className="section-head"><h2>Zona de risco</h2></div>
        <button className="btn btn--danger" onClick={handleClearAll}>Apagar todos os dados</button>
      </section>
    </div>
  );
}
