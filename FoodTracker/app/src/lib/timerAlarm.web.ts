// Ton und Vibration, wenn ein Timer im Kochmodus abläuft – im Browser (Backlog V5.1 Teil 3). Dieselbe Tonfolge wie
// assets/sounds/timer.wav am Handy, aber über Web Audio gerechnet, ohne die Datei zu laden; Vibration über
// navigator.vibrate, wo es sie gibt (Android-Browser – Safari auf dem iPhone kann es nicht).

/** Beginn jedes Piepsers in Sekunden – wie BEEPS in scripts/timer-sound.cjs. */
const BEEPS = [0, 0.2, 0.7, 0.9, 1.4, 1.6];
const LENGTH = 0.12;
const FREQUENCY = 1175;
const VOLUME = 0.3;
/** Vibrieren, Pause, vibrieren … (ms) – dreimal wie am Handy. */
const VIBRATION = [500, 250, 500, 250, 500];

type AudioContextClass = typeof AudioContext;
let context: AudioContext | null = null;

/**
 * Browser spielen Ton erst nach einem Tipp: Beim Tipp auf eine Timer-Taste den Audio-Kontext anlegen bzw. aufwecken –
 * Safari auf dem iPhone zusätzlich mit einem stummen Ton –, damit der Signalton später ohne Tipp klingen darf.
 */
export function prepareAlarm(): void {
  try {
    const Context: AudioContextClass | undefined =
      globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: AudioContextClass }).webkitAudioContext;
    if (!Context) return;
    if (!context) {
      context = new Context();
      const silence = context.createBufferSource();
      silence.buffer = context.createBuffer(1, 1, context.sampleRate);
      silence.connect(context.destination);
      silence.start();
    }
    if (context.state === "suspended") context.resume().catch(() => undefined);
  } catch {
    context = null;
  }
}

/** Ton und Vibration, wenn ein Timer abläuft. */
export function ringAlarm(): void {
  try {
    navigator.vibrate?.(VIBRATION);
  } catch {
    // Ohne Vibration bleibt der Ton.
  }
  prepareAlarm();
  if (!context) return;
  try {
    const start = context.currentTime + 0.05;
    for (const at of BEEPS) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = FREQUENCY;
      const t = start + at;
      // Weich ein- und ausblenden, sonst knackt es.
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(VOLUME, t + 0.008);
      gain.gain.setValueAtTime(VOLUME, t + LENGTH - 0.025);
      gain.gain.linearRampToValueAtTime(0, t + LENGTH);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(t);
      oscillator.stop(t + LENGTH);
    }
  } catch {
    // Kein Ton: Vibration und Leiste zeigen es trotzdem.
  }
}
