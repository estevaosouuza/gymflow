import { db } from '../db/database';
import type { ExportData } from '../types';
import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export async function exportAllData(): Promise<ExportData> {
  const [profiles, plans, days, exercises, history, measurements, library, settings] =
    await Promise.all([
      db.profiles.toArray(),
      db.plans.toArray(),
      db.days.toArray(),
      db.exercises.toArray(),
      db.history.toArray(),
      db.measurements.toArray(),
      db.library.toArray(),
      db.settings.toArray(),
    ]);

  return {
    version: '1.0.0',
    exportedAt: new Date().toISOString(),
    profile: profiles[0],
    plans,
    days,
    exercises,
    history,
    measurements,
    library,
    settings: settings[0],
  };
}

export async function downloadJSON(data: ExportData): Promise<void> {
  const json = JSON.stringify(data, null, 2);
  const date = new Date().toISOString().split('T')[0];
  const fileName = `gym-backup-${date}.json`;

  if (Capacitor.isNativePlatform()) {
    await Filesystem.writeFile({
      path: fileName,
      data: json,
      directory: Directory.Documents,
      encoding: Encoding.UTF8,
    });

    const uri = await Filesystem.getUri({
      path: fileName,
      directory: Directory.Documents,
    });

    await Share.share({
      title: 'Backup Gym Flow',
      text: 'Arquivo de backup exportado',
      url: uri.uri,
      dialogTitle: 'Salvar ou compartilhar backup',
    });
    return;
  }

  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function exportAndDownload(): Promise<void> {
  const data = await exportAllData();
  await downloadJSON(data);
}

export type ImportMode = 'replace' | 'merge';

export async function importData(data: ExportData, mode: ImportMode = 'replace'): Promise<void> {
  if (mode === 'replace') {
    await db.transaction(
      'rw',
      [db.profiles, db.plans, db.days, db.exercises, db.history, db.measurements, db.library, db.settings],
      async () => {
        await db.profiles.clear();
        await db.plans.clear();
        await db.days.clear();
        await db.exercises.clear();
        await db.history.clear();
        await db.measurements.clear();
        await db.library.clear();
        await db.settings.clear();

        if (data.profile) await db.profiles.put(data.profile);
        if (data.plans.length) await db.plans.bulkPut(data.plans);
        if (data.days.length) await db.days.bulkPut(data.days);
        if (data.exercises.length) await db.exercises.bulkPut(data.exercises);
        if (data.history.length) await db.history.bulkPut(data.history);
        if (data.measurements.length) await db.measurements.bulkPut(data.measurements);
        if (data.library.length) await db.library.bulkPut(data.library);
        if (data.settings) await db.settings.put(data.settings);
      }
    );
  } else {
    // merge: preserve imported ids and upsert existing records
    if (data.profile) {
      const existing = await db.profiles.count();
      if (!existing) await db.profiles.put(data.profile);
    }
    if (data.plans.length) await db.plans.bulkPut(data.plans);
    if (data.days.length) await db.days.bulkPut(data.days);
    if (data.exercises.length) await db.exercises.bulkPut(data.exercises);
    if (data.history.length) await db.history.bulkPut(data.history);
    if (data.measurements.length) await db.measurements.bulkPut(data.measurements);
    if (data.library.length) await db.library.bulkPut(data.library);
    if (data.settings) await db.settings.put(data.settings);
  }
}

export async function parseImportFile(file: File): Promise<ExportData> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target?.result as string) as ExportData;
        if (!data.version || !data.plans) throw new Error('Arquivo inválido');
        resolve(data);
      } catch (err) {
        reject(new Error('Arquivo JSON inválido ou corrompido.'));
      }
    };
    reader.onerror = () => reject(new Error('Erro ao ler o arquivo.'));
    reader.readAsText(file);
  });
}

export async function clearAllData(): Promise<void> {
  await db.transaction(
    'rw',
    [db.profiles, db.plans, db.days, db.exercises, db.history, db.measurements, db.library, db.settings],
    async () => {
      await db.profiles.clear();
      await db.plans.clear();
      await db.days.clear();
      await db.exercises.clear();
      await db.history.clear();
      await db.measurements.clear();
      await db.library.clear();
      await db.settings.clear();
    }
  );
}

