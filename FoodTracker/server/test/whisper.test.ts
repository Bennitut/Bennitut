import { describe, expect, it } from "vitest";
import { WhisperError, cleanTranscript, transcribe, whisperConfigProblem, whisperSettingsFromEnv, type WhisperSettings } from "../src/ai/whisper.js";

// Spracherkennung für den Rezept-Import aus hochgeladenen Videos (9.4 Teil 3): Der Ton geht an einen Whisper-Server
// (whisper.cpp oder OpenAI-kompatibel) – ohne echten Server, `fetch` ist nachgebaut.

/** Anfang einer WAV-Datei („RIFF“) – der Inhalt spielt für die Tests keine Rolle. */
const WAV = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4]);

const CPP: WhisperSettings = { url: "http://127.0.0.1:8080/inference", kind: "whisper.cpp", model: "whisper-1", timeoutMs: 5000 };
const OPENAI: WhisperSettings = {
  url: "https://stt.example.org/v1/audio/transcriptions",
  kind: "openai",
  model: "Systran/faster-whisper-small",
  apiKey: "geheimer-schluessel",
  timeoutMs: 5000,
};

interface Sent {
  url: string;
  headers: Record<string, string>;
  form: FormData;
}

/** Nachgebauter Whisper-Server: merkt sich die Anfrage und antwortet mit `respond`. */
function fakeWhisper(respond: () => Response | Promise<Response>) {
  const sent: Sent[] = [];
  const fetchFn = async (url: string, init?: RequestInit) => {
    sent.push({ url, headers: Object.fromEntries(new Headers(init?.headers).entries()), form: init?.body as FormData });
    return respond();
  };
  return { fetchFn, sent };
}

describe("Whisper-Einstellungen", () => {
  it("ohne WHISPER_URL keine Spracherkennung", () => {
    expect(whisperSettingsFromEnv({})).toBeNull();
    expect(whisperSettingsFromEnv({ WHISPER_URL: "  " })).toBeNull();
  });

  it("whisper.cpp: eine Adresse ohne Pfad heißt /inference", () => {
    // Standard-Zeitlimit: 5 Minuten.
    expect(whisperSettingsFromEnv({ WHISPER_URL: "http://127.0.0.1:8080/" })).toEqual({ ...CPP, timeoutMs: 300_000 });
    expect(whisperSettingsFromEnv({ WHISPER_URL: "http://127.0.0.1:8080" })?.url).toBe("http://127.0.0.1:8080/inference");
    expect(whisperSettingsFromEnv({ WHISPER_URL: "http://laptop:8080/inference" })?.kind).toBe("whisper.cpp");
  });

  it("OpenAI-kompatibel: Pfad bleibt, Modell, Schlüssel und Zeitlimit aus der Umgebung", () => {
    expect(
      whisperSettingsFromEnv({
        WHISPER_URL: "https://stt.example.org/v1/audio/transcriptions",
        WHISPER_MODEL: "Systran/faster-whisper-small",
        WHISPER_API_KEY: " geheimer-schluessel ",
        WHISPER_TIMEOUT_SECONDS: "5",
      }),
    ).toEqual(OPENAI);
    // Unbrauchbares Zeitlimit: Standard (5 Minuten).
    expect(whisperSettingsFromEnv({ WHISPER_URL: "http://127.0.0.1:8080", WHISPER_TIMEOUT_SECONDS: "abc" })?.timeoutMs).toBe(300_000);
  });

  it("findet Einstellungen, mit denen der Server lieber nicht startet", () => {
    expect(whisperConfigProblem(CPP)).toBeNull();
    expect(whisperConfigProblem(OPENAI)).toBeNull();
    expect(whisperConfigProblem({ ...CPP, url: "kein Link" })).toMatch(/WHISPER_URL/);
    expect(whisperConfigProblem({ ...CPP, url: "ftp://127.0.0.1/inference" })).toMatch(/http/);
    expect(whisperConfigProblem({ ...CPP, url: "http://nutzer:pw@127.0.0.1:8080/inference" })).toMatch(/WHISPER_API_KEY/);
    // Ein Schlüssel geht nie unverschlüsselt durchs Internet – im eigenen Netz ist http in Ordnung.
    expect(whisperConfigProblem({ ...OPENAI, url: "http://stt.example.org/v1/audio/transcriptions" })).toMatch(/https/);
    expect(whisperConfigProblem({ ...OPENAI, url: "http://192.168.1.20:8000/v1/audio/transcriptions" })).toBeNull();
  });
});

describe("Spracherkennung", () => {
  it("schickt den Ton an whisper.cpp und lässt die Sprache erkennen", async () => {
    const whisper = fakeWhisper(() => Response.json({ text: " Zuerst 200 Gramm rote Linsen kochen.\n" }));
    expect(await transcribe(CPP, WAV, whisper.fetchFn)).toBe("Zuerst 200 Gramm rote Linsen kochen.");
    const [request] = whisper.sent;
    expect(request!.url).toBe("http://127.0.0.1:8080/inference");
    const file = request!.form.get("file") as File;
    expect(file.name).toBe("audio.wav");
    expect(file.type).toBe("audio/wav");
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(WAV);
    expect(request!.form.get("response_format")).toBe("json");
    expect(request!.form.get("temperature")).toBe("0");
    // whisper.cpp nimmt sonst die Sprache, mit der er gestartet wurde (Standard Englisch).
    expect(request!.form.get("language")).toBe("auto");
    expect(request!.form.get("model")).toBeNull();
    expect(request!.headers.authorization).toBeUndefined();
  });

  it("schickt OpenAI-kompatiblen Servern das Modell und den Schlüssel, die Sprache erkennen sie selbst", async () => {
    const whisper = fakeWhisper(() => Response.json({ text: "Add the lentils." }));
    expect(await transcribe(OPENAI, WAV, whisper.fetchFn)).toBe("Add the lentils.");
    const [request] = whisper.sent;
    expect(request!.form.get("model")).toBe("Systran/faster-whisper-small");
    expect(request!.form.get("language")).toBeNull();
    expect(request!.headers.authorization).toBe("Bearer geheimer-schluessel");
  });

  it("räumt Markierungen ohne Sprache und Leerzeilen weg", () => {
    expect(cleanTranscript("[BLANK_AUDIO]")).toBe("");
    expect(cleanTranscript(" [MUSIC]\n Dann   die Zwiebeln\n\n anbraten. [BLANK_AUDIO] ")).toBe("Dann die Zwiebeln anbraten.");
    // Normale eckige Klammern im Gesprochenen bleiben.
    expect(cleanTranscript("Etwa [2] Esslöffel")).toBe("Etwa [2] Esslöffel");
  });

  it("meldet Fehler des Servers, unlesbare Antworten, Zeitüberschreitung und fehlende Verbindung", async () => {
    const failing = async (respond: () => Response | Promise<Response>) =>
      transcribe(CPP, WAV, fakeWhisper(respond).fetchFn).then(
        () => null,
        (e: unknown) => e,
      );
    expect(await failing(() => new Response("kaputt", { status: 500 }))).toMatchObject({ code: "unavailable" });
    expect(await failing(() => new Response("nicht erlaubt", { status: 401 }))).toMatchObject({ code: "unavailable" });
    expect(await failing(() => new Response("<html>", { status: 200 }))).toMatchObject({ code: "unreadable" });
    expect(await failing(() => Response.json({ segments: [] }))).toMatchObject({ code: "unreadable" });
    expect(
      await failing(() => {
        throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
      }),
    ).toMatchObject({ code: "timeout" });
    const offline = await failing(() => {
      throw new TypeError("fetch failed");
    });
    expect(offline).toBeInstanceOf(WhisperError);
    expect(offline).toMatchObject({ code: "unavailable" });
    // Die Meldung nennt die Adresse ohne Pfad (dort könnte ein Schlüssel stehen).
    expect(String((offline as Error).message)).toContain("http://127.0.0.1:8080");
    expect(String((offline as Error).message)).not.toContain("/inference");
  });
});
