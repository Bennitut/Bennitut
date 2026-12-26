// Für start-test.cmd (Vorrang V3.2): Findet der Server ffmpeg und ffprobe für den Video-Import? Dieselbe Suche wie beim
// Start (src/video/tools.ts: FFMPEG_PATH, PATH, Ordner von winget) mit denselben Einstellungen (server/.env).
//
//   npm run --silent ffmpeg:check
//
// Exit-Code 0: gefunden – oder der Video-Import ist aus (VIDEO_MAX_MB=0). 1: fehlt – start-test.cmd installiert es dann
// mit winget. 2: FFMPEG_PATH bzw. FFPROBE_PATH stimmt nicht – dann nichts installieren, sondern die Einstellung prüfen.
import "../src/env.js";
import { videoLimitsFromEnv } from "../src/video/settings.js";
import { findVideoTools } from "../src/video/tools.js";

const limits = videoLimitsFromEnv();
if (limits.ok && limits.maxBytes === 0) {
  console.log("Video-Import: aus (VIDEO_MAX_MB=0)");
  process.exit(0);
}

const found = await findVideoTools();
if (found.ok) {
  console.log(`Video-Import: ffmpeg ${found.version} gefunden${found.source === "winget" ? " (im Ordner von winget)" : ""}.`);
  process.exit(0);
}
console.log(`Video-Import: ${found.problem}.`);
process.exit(found.explicit ? 2 : 1);
