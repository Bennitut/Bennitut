import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import { Platform, Vibration } from "react-native";

// Ton und Vibration, wenn ein Timer im Kochmodus abläuft (Backlog V5.1 Teil 3) – am Handy, in Expo Go mit expo-audio
// (laut Expo-Doku zu SDK 58 enthalten) und der Vibration von React Native. Im Browser nimmt Metro timerAlarm.web.ts.

/** Selbst erzeugter Signalton, rund 1,8 Sekunden (scripts/timer-sound.cjs). */
const SOUND = require("../../assets/sounds/timer.wav");

/**
 * Android: warten, vibrieren, warten, vibrieren … (ms). iOS vibriert immer gleich lang (rund 0,4 s) – dort zählen nur
 * die Pausen dazwischen; beide Male dreimal.
 */
const VIBRATION = Platform.OS === "android" ? [0, 500, 250, 500, 250, 500] : [0, 700, 700];

/** Ein Player für die ganze Laufzeit der App: klein, und der Ton ist sofort bereit, wenn ein Timer abläuft. */
let player: AudioPlayer | null = null;

/**
 * Beim Tipp auf eine Timer-Taste: Ton laden und die Wiedergabe einstellen – er klingt auch im Lautlos-Modus (wie ein
 * Wecker) und macht laufende Musik nur kurz leiser, statt sie anzuhalten. Fehler übergeht sie: Dann bleiben Vibration
 * und die Leiste im Kochmodus.
 */
export function prepareAlarm(): void {
  if (player) return;
  try {
    player = createAudioPlayer(SOUND);
    setAudioModeAsync({ playsInSilentMode: true, interruptionMode: "duckOthers", shouldPlayInBackground: false }).catch(() => undefined);
  } catch {
    player = null;
  }
}

/** Ton und Vibration, wenn ein Timer abläuft. */
export function ringAlarm(): void {
  try {
    Vibration.vibrate(VIBRATION);
  } catch {
    // Ohne Vibration bleibt der Ton.
  }
  prepareAlarm();
  if (!player) return;
  try {
    player.seekTo(0).catch(() => undefined);
    player.play();
  } catch {
    // Kein Ton (Audio gerade belegt o. Ä.): Vibration und Leiste zeigen es trotzdem.
  }
}
