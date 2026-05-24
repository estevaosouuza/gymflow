import { playRestFinishedSound } from './audio';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (Capacitor.isNativePlatform()) {
    const status = await LocalNotifications.checkPermissions();
    if (status.display === 'granted') return 'granted';

    const requested = await LocalNotifications.requestPermissions();
    return requested.display === 'granted' ? 'granted' : 'denied';
  }

  if (!('Notification' in window)) return 'denied';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission !== 'denied') {
    return await Notification.requestPermission();
  }
  return Notification.permission;
}

function vibrateWeb(pattern: number | number[]): void {
  try {
    if ('vibrate' in navigator) {
      navigator.vibrate(pattern);
    }
  } catch {
    // silently ignore
  }
}

async function vibrate(pattern: number | number[]): Promise<void> {
  try {
    if (Capacitor.isNativePlatform()) {
      if (Array.isArray(pattern) && pattern.length >= 5) {
        await Haptics.notification({ type: NotificationType.Success });
        return;
      }

      if (Array.isArray(pattern) && pattern.length >= 3) {
        await Haptics.impact({ style: ImpactStyle.Medium });
        return;
      }

      await Haptics.impact({ style: ImpactStyle.Light });
      return;
    }

    vibrateWeb(pattern);
  } catch {
    vibrateWeb(pattern);
  }
}

function showBrowserNotification(title: string, body: string): void {
  if (Capacitor.isNativePlatform()) {
    LocalNotifications.schedule({
      notifications: [
        {
          id: Date.now() % 2147483647,
          title,
          body,
          schedule: { at: new Date(Date.now() + 100) },
        },
      ],
    }).catch(() => {
      // silently ignore
    });
    return;
  }

  try {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(title, {
        body,
        icon: '/icons/icon-192.svg',
        badge: '/icons/icon-72.svg',
        tag: 'gym-alert',
      });
    }
  } catch {
    // silently ignore
  }
}

export interface NotifyOptions {
  soundEnabled?: boolean;
  vibrationEnabled?: boolean;
  onVisualAlert?: (message: string) => void;
}

export async function notifyRestFinished(options: NotifyOptions = {}): Promise<void> {
  const { soundEnabled = true, vibrationEnabled = true, onVisualAlert } = options;

  // 1. Som
  if (soundEnabled) {
    await playRestFinishedSound();
  }

  // 2. Vibração
  if (vibrationEnabled) {
    await vibrate([300, 100, 300, 100, 600]);
  }

  // 3. Alerta visual (callback para o componente)
  onVisualAlert?.('Descanso finalizado! Prepare-se!');

  // 4. Notificação do navegador
  showBrowserNotification('Descanse concluído! 💪', 'Hora da próxima série!');
}

export async function notifyExerciseComplete(exerciseName: string, options: NotifyOptions = {}): Promise<void> {
  const { soundEnabled = true, vibrationEnabled = true, onVisualAlert } = options;

  if (soundEnabled) {
    const { playExerciseCompleteSound } = await import('./audio');
    await playExerciseCompleteSound();
  }

  if (vibrationEnabled) {
    await vibrate([200, 100, 200]);
  }

  onVisualAlert?.(`Exercício "${exerciseName}" concluído!`);
  showBrowserNotification(`Exercício concluído! ✅`, `${exerciseName} finalizado. Próximo exercício!`);
}

export async function notifyWorkoutComplete(options: NotifyOptions = {}): Promise<void> {
  const { soundEnabled = true, vibrationEnabled = true, onVisualAlert } = options;

  if (soundEnabled) {
    const { playWorkoutCompleteSound } = await import('./audio');
    await playWorkoutCompleteSound();
  }

  if (vibrationEnabled) {
    await vibrate([500, 200, 500, 200, 500]);
  }

  onVisualAlert?.('Treino concluído! Parabéns! 🏆');
  showBrowserNotification('Treino Concluído! 🏆', 'Excelente trabalho! Seu treino foi salvo.');
}

export function notifyPlanCycleCompleted(planName: string, endDateLabel: string): void {
  showBrowserNotification(
    'Ciclo de treino finalizado',
    `A ficha "${planName}" encerrou em ${endDateLabel}. Defina um novo periodo.`
  );
}

export async function testVibration(): Promise<void> {
  await vibrate([200, 100, 200, 100, 400]);
}
