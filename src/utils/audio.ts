let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext {
  if (!audioCtx || audioCtx.state === 'closed') {
    audioCtx = new AudioContext();
  }
  return audioCtx;
}

function beep(frequency: number, duration: number, volume = 0.6): Promise<void> {
  return new Promise((resolve) => {
    try {
      const ctx = getAudioContext();
      const oscillator = ctx.createOscillator();
      const gainNode = ctx.createGain();
      oscillator.connect(gainNode);
      gainNode.connect(ctx.destination);
      oscillator.frequency.value = frequency;
      oscillator.type = 'sine';
      gainNode.gain.setValueAtTime(volume, ctx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration / 1000);
      oscillator.start(ctx.currentTime);
      oscillator.stop(ctx.currentTime + duration / 1000);
      oscillator.onended = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function playRestFinishedSound(): Promise<void> {
  await beep(880, 200);
  await new Promise((r) => setTimeout(r, 80));
  await beep(880, 200);
  await new Promise((r) => setTimeout(r, 80));
  await beep(1046, 400);
}

export async function playExerciseCompleteSound(): Promise<void> {
  await beep(523, 150);
  await new Promise((r) => setTimeout(r, 60));
  await beep(659, 150);
  await new Promise((r) => setTimeout(r, 60));
  await beep(784, 300);
}

export async function playSetCompleteSound(): Promise<void> {
  await beep(660, 150);
}

export async function playWorkoutCompleteSound(): Promise<void> {
  await beep(523, 200);
  await new Promise((r) => setTimeout(r, 60));
  await beep(659, 200);
  await new Promise((r) => setTimeout(r, 60));
  await beep(784, 200);
  await new Promise((r) => setTimeout(r, 60));
  await beep(1046, 500);
}

export async function playTestSound(): Promise<void> {
  await playRestFinishedSound();
}

export function resumeAudioContext(): void {
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
}
