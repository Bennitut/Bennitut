// Grenzen für den Rezept-Import aus hochgeladenen Videos (Vorrang 1, 9.4 Teil 3) aus der Umgebung bzw. server/.env.

/**
 * Größtes Video in MB (VIDEO_MAX_MB). 90 MB reichen für Reels und Shorts in voller Qualität und für einige Minuten
 * Bildschirmaufnahme – und bleiben unter den 100 MB, die Cloudflare (Tunnel, Render) je Anfrage durchlässt.
 */
export const DEFAULT_VIDEO_MAX_MB = 90;
/** Längstes Video in Minuten (VIDEO_MAX_MINUTES): Reels und Shorts bis 3, TikTok bis 10 Minuten. */
export const DEFAULT_VIDEO_MAX_MINUTES = 10;

const whole = (value: string | undefined) => {
  const v = value?.trim() ?? "";
  return v === "" ? null : /^\d{1,6}$/.test(v) ? Number(v) : Number.NaN;
};

/** maxBytes 0 = Video-Import aus. Unklare Werte lassen den Server nicht starten – wie bei den übrigen Grenzen. */
export function videoLimitsFromEnv(env: NodeJS.ProcessEnv = process.env): { ok: true; maxBytes: number; maxSeconds: number } | { ok: false; problem: string } {
  const mb = whole(env.VIDEO_MAX_MB) ?? DEFAULT_VIDEO_MAX_MB;
  if (!Number.isInteger(mb) || mb > 2000) {
    return { ok: false, problem: `VIDEO_MAX_MB="${env.VIDEO_MAX_MB?.trim()}" ist keine ganze Zahl von 0 bis 2000 (z. B. 90; 0 = Video-Import aus).` };
  }
  const minutes = whole(env.VIDEO_MAX_MINUTES) ?? DEFAULT_VIDEO_MAX_MINUTES;
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 180) {
    return { ok: false, problem: `VIDEO_MAX_MINUTES="${env.VIDEO_MAX_MINUTES?.trim()}" ist keine ganze Zahl von 1 bis 180 (z. B. 10).` };
  }
  return { ok: true, maxBytes: mb * 1024 * 1024, maxSeconds: minutes * 60 };
}
