// Erzeugt den Signalton der Timer im Kochmodus (Backlog V5.1 Teil 3) als assets/sounds/timer.wav – selbst gerechnet,
// ohne fremde Aufnahmen und ohne Lizenzfragen. Die App spielt ihn am Handy über expo-audio (src/lib/timerAlarm.ts);
// im Browser spielt src/lib/timerAlarm.web.ts dieselbe Tonfolge über Web Audio, ohne die Datei zu laden.
//
//   node scripts/timer-sound.cjs        # schreibt assets/sounds/timer.wav neu (gleiche Eingaben, gleiche Datei)
//
// Drei Doppelpiepser (je 0,12 s, 0,08 s Pause, dann 0,38 s Ruhe) mit 1175 Hz (d''') und etwas Oberton, damit man sie
// auch neben der Dunstabzugshaube hört; weiche Ein- und Ausblendung gegen Knackser. 22 050 Hz, mono, 16 Bit.
const { Buffer } = require("node:buffer");
const fs = require("node:fs");
const path = require("node:path");

const RATE = 22_050;
const FREQUENCY = 1175;
/** Beginn jedes Piepsers in Sekunden – dieselben Zeiten wie BEEPS in src/lib/timerAlarm.web.ts. */
const BEEPS = [0, 0.2, 0.7, 0.9, 1.4, 1.6];
const LENGTH = 0.12;
const ATTACK = 0.008;
const RELEASE = 0.025;
const PEAK = 0.6;

const total = Math.ceil((BEEPS[BEEPS.length - 1] + LENGTH + 0.05) * RATE);
const samples = new Float64Array(total);
for (const start of BEEPS) {
  const from = Math.round(start * RATE);
  const count = Math.round(LENGTH * RATE);
  for (let i = 0; i < count; i++) {
    const t = i / RATE;
    const envelope = Math.min(1, t / ATTACK, (LENGTH - t) / RELEASE);
    const wave = Math.sin(2 * Math.PI * FREQUENCY * t) + 0.25 * Math.sin(2 * Math.PI * 2 * FREQUENCY * t);
    samples[from + i] += (PEAK / 1.25) * envelope * wave;
  }
}

const data = Buffer.alloc(total * 2);
samples.forEach((s, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32_767), i * 2));
const header = Buffer.alloc(44);
header.write("RIFF", 0, "ascii");
header.writeUInt32LE(36 + data.length, 4);
header.write("WAVE", 8, "ascii");
header.write("fmt ", 12, "ascii");
header.writeUInt32LE(16, 16); // Länge des fmt-Blocks
header.writeUInt16LE(1, 20); // PCM
header.writeUInt16LE(1, 22); // mono
header.writeUInt32LE(RATE, 24);
header.writeUInt32LE(RATE * 2, 28); // Bytes je Sekunde
header.writeUInt16LE(2, 32); // Bytes je Abtastwert
header.writeUInt16LE(16, 34); // Bit je Abtastwert
header.write("data", 36, "ascii");
header.writeUInt32LE(data.length, 40);

const out = path.resolve(__dirname, "../assets/sounds/timer.wav");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, Buffer.concat([header, data]));
console.log(`${path.relative(process.cwd(), out)}: ${(total / RATE).toFixed(2)} s, ${Math.round((44 + data.length) / 1024)} KB`);
