import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react';
import { db, getOrCreateSettings } from '../db/database';
import type { AppSettings } from '../types';

interface Toast {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info' | 'warning';
}

interface AppContextValue {
  settings: AppSettings;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  toast: Toast | null;
  showToast: (message: string, type?: Toast['type']) => void;
  theme: 'light' | 'dark';
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>({
    defaultRestSeconds: 60,
    weightUnit: 'kg',
    measureUnit: 'cm',
    soundEnabled: true,
    vibrationEnabled: true,
    theme: 'dark',
  });
  const [toast, setToast] = useState<Toast | null>(null);

  useEffect(() => {
    getOrCreateSettings().then(setSettings);
  }, []);

  const resolvedTheme: 'light' | 'dark' = (() => {
    if (settings.theme === 'system') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return settings.theme;
  })();

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', resolvedTheme);
  }, [resolvedTheme]);

  const updateSettings = useCallback(async (partial: Partial<AppSettings>) => {
    const current = await getOrCreateSettings();
    const updated = { ...current, ...partial };
    await db.settings.update(current.id!, updated);
    setSettings(updated);
  }, []);

  const showToast = useCallback((message: string, type: Toast['type'] = 'info') => {
    const id = Date.now().toString();
    setToast({ id, message, type });
    setTimeout(() => setToast(null), 3500);
  }, []);

  return (
    <AppContext.Provider value={{ settings, updateSettings, toast, showToast, theme: resolvedTheme }}>
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppContext must be used within AppProvider');
  return ctx;
}
