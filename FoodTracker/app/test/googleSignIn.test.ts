import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  GOOGLE_SCRIPT_URL,
  googleButtonOptions,
  googleOption,
  googleScriptLoader,
  googleSignInSession,
  linkRequiredEmail,
  type GoogleIdApi,
  type GoogleIdConfig,
  type ScriptHost,
} from "../src/lib/googleSignIn";
import { UI_LANGUAGES, translate } from "../src/i18n";

// Backlog V3.3 Teil 2: „Mit Google anmelden“ im Browser über „Google Identity Services“ (Knopf von Google, ID-Token
// direkt an die Seite). Das Skript von Google lädt erst, wenn jemand auf den eigenen Knopf tippt. In Expo Go geht die
// Anmeldung nicht (Expo-Doku), dort steht ein Satz statt des Knopfs.

const page = (url: string) => {
  const { protocol, hostname } = new URL(url);
  return { protocol, hostname };
};
const localhost = page("http://localhost:8081/login");

describe("Was die Anmeldeseite zu Google zeigt", () => {
  it("zeigt nichts, wenn der Server Google nicht anbietet", () => {
    assert.deepEqual(googleOption({ platform: "web", serverGoogle: false, serverClientId: "web-id", page: localhost }), { kind: "off" });
    assert.deepEqual(googleOption({ platform: "ios", serverGoogle: false }), { kind: "off" });
  });

  it("zeigt im Browser den Knopf mit der Client-ID vom Server – vor der aus der App-Konfiguration", () => {
    assert.deepEqual(googleOption({ platform: "web", serverGoogle: true, serverClientId: " web-id ", envClientId: "env-id", page: localhost }), {
      kind: "button",
      clientId: "web-id",
    });
  });

  it("nimmt EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID, wenn der Server keine Client-ID für Websites nennt", () => {
    assert.deepEqual(googleOption({ platform: "web", serverGoogle: true, envClientId: "env-id", page: localhost }), { kind: "button", clientId: "env-id" });
  });

  it("zeigt im Browser nichts ohne Client-ID für Websites (Server nur mit Client-IDs für iOS oder Android)", () => {
    assert.deepEqual(googleOption({ platform: "web", serverGoogle: true, serverClientId: "", envClientId: "  ", page: localhost }), { kind: "off" });
  });

  it("zeigt auf dem Handy (Expo Go) den Satz statt des Knopfs", () => {
    assert.deepEqual(googleOption({ platform: "ios", serverGoogle: true, serverClientId: "web-id" }), { kind: "native" });
    assert.deepEqual(googleOption({ platform: "android", serverGoogle: true, serverClientId: "web-id" }), { kind: "native" });
  });

  it("zeigt den Knopf über https und auf dem Laptop selbst, den Hinweis bei http mit WLAN-Adresse", () => {
    const option = (url: string) => googleOption({ platform: "web", serverGoogle: true, serverClientId: "web-id", page: page(url) }).kind;
    assert.equal(option("https://bennitut.github.io/Bennitut/login"), "button");
    assert.equal(option("http://localhost:8081/login"), "button");
    assert.equal(option("http://127.0.0.1:8081/login"), "button");
    assert.equal(option("http://[::1]:8081/login"), "button");
    // Google nimmt als JavaScript-Quelle nur https oder localhost – vom iPhone im WLAN käme eine Fehlerseite von Google.
    assert.equal(option("http://192.168.0.10:8081/login"), "insecure");
    assert.equal(option("http://laptop.local:8081/login"), "insecure");
  });
});

describe("Knopf von Google", () => {
  it("in der Sprache der App, so breit wie Platz ist (Google erlaubt höchstens 400 Pixel)", () => {
    const options = googleButtonOptions("de-AT", 320);
    assert.equal(options.locale, "de");
    assert.equal(options.width, 320);
    assert.equal(options.type, "standard");
    assert.equal(options.text, "signin_with");
    assert.equal(googleButtonOptions("fr", 900).width, 400);
    assert.equal(googleButtonOptions("it", 120).width, 200);
  });
});

describe("Frage nach dem Passwort zum Verknüpfen", () => {
  /** Fehler wie ApiError aus lib/api.ts (der Test kann api.ts nicht laden – dort stecken native Module). */
  const apiError = (code: string, details: Record<string, unknown> = {}) => Object.assign(new Error(code), { code, details: { error: code, ...details } });

  it("liest die Adresse aus der Antwort auth_link_required", () => {
    assert.equal(linkRequiredEmail(apiError("auth_link_required", { email: "anna@example.com" })), "anna@example.com");
  });

  it("fragt auch ohne Adresse in der Antwort nach dem Passwort", () => {
    assert.equal(linkRequiredEmail(apiError("auth_link_required")), "");
  });

  it("übergeht andere Fehler", () => {
    assert.equal(linkRequiredEmail(apiError("auth_invalid_token")), null);
    assert.equal(linkRequiredEmail(new Error("network")), null);
    assert.equal(linkRequiredEmail(undefined), null);
  });
});

/** Nachgebautes google.accounts.id: merkt sich, was die App einrichtet und wo sie den Knopf zeigt. */
function fakeGoogle() {
  const configs: GoogleIdConfig[] = [];
  const buttons: { parent: unknown; locale?: string }[] = [];
  const api: GoogleIdApi = {
    initialize: (config) => configs.push(config),
    renderButton: (parent, options) => buttons.push({ parent, locale: options.locale }),
  };
  /** Wie Google nach dem Tippen auf seinen Knopf: ruft die zuletzt eingerichtete Funktion mit dem ID-Token. */
  const answer = (credential?: string) => configs.at(-1)?.callback(credential === undefined ? {} : { credential, select_by: "btn" });
  return { api, configs, buttons, answer };
}

/** Browser zum Nachbauen: zählt eingefügte Skripte, Laden und Fehler löst der Test selbst aus. */
function fakeHost(google?: GoogleIdApi) {
  const scripts: { src: string; load: () => void; fail: () => void }[] = [];
  let loaded: GoogleIdApi | undefined;
  const host: ScriptHost = {
    addScript: (src, onLoad, onError) => scripts.push({ src, load: onLoad, fail: onError }),
    googleId: () => loaded,
  };
  /** Skript fertig geladen: Danach gibt es google.accounts.id (außer `withoutApi`). */
  const finish = (withoutApi = false) => {
    if (!withoutApi) loaded = google;
    scripts.at(-1)?.load();
  };
  return { host, scripts, finish, preload: () => (loaded = google) };
}

const rejectsWith = (promise: Promise<unknown>, code: string) => assert.rejects(promise, (e: { code?: string }) => e.code === code);

describe("Skript von Google laden", () => {
  it("lädt nichts, bevor jemand tippt, dann genau einmal – auch bei mehrfachem Tippen", async () => {
    const google = fakeGoogle();
    const browser = fakeHost(google.api);
    const load = googleScriptLoader(browser.host);
    assert.equal(browser.scripts.length, 0);
    const first = load();
    const second = load();
    assert.deepEqual(
      browser.scripts.map((s) => s.src),
      [GOOGLE_SCRIPT_URL],
    );
    browser.finish();
    assert.equal(await first, google.api);
    assert.equal(await second, google.api);
    assert.equal(await load(), google.api);
    assert.equal(browser.scripts.length, 1);
  });

  it("nimmt ein schon geladenes Skript, ohne es noch einmal einzufügen", async () => {
    const google = fakeGoogle();
    const browser = fakeHost(google.api);
    browser.preload();
    assert.equal(await googleScriptLoader(browser.host)(), google.api);
    assert.equal(browser.scripts.length, 0);
  });

  it("meldet google_unavailable, wenn das Skript nicht lädt, und versucht es beim nächsten Tippen neu", async () => {
    const google = fakeGoogle();
    const browser = fakeHost(google.api);
    const load = googleScriptLoader(browser.host);
    const failed = load();
    browser.scripts[0].fail();
    await rejectsWith(failed, "google_unavailable");
    const again = load();
    assert.equal(browser.scripts.length, 2);
    browser.finish();
    assert.equal(await again, google.api);
  });

  it("meldet google_unavailable, wenn das Skript zwar lädt, aber google.accounts.id fehlt", async () => {
    const browser = fakeHost(fakeGoogle().api);
    const load = googleScriptLoader(browser.host);
    const loading = load();
    browser.finish(true);
    await rejectsWith(loading, "google_unavailable");
  });

  it("meldet google_unavailable nach dem Zeitlimit (z. B. Werbeblocker, der die Anfrage hängen lässt)", async () => {
    const browser = fakeHost(fakeGoogle().api);
    const load = googleScriptLoader(browser.host, 20);
    await rejectsWith(load(), "google_unavailable");
    // Kommt das Skript doch noch, gilt es beim nächsten Tippen.
    browser.finish();
    assert.equal(await load(), browser.host.googleId());
    assert.equal(browser.scripts.length, 1);
  });
});

describe("Anmeldung über den Knopf von Google", () => {
  const ready = () => {
    const google = fakeGoogle();
    const browser = fakeHost(google.api);
    browser.preload();
    return { google, session: googleSignInSession(googleScriptLoader(browser.host)) };
  };
  const button = googleButtonOptions("de", 300);

  it("richtet Google einmal je Client-ID ein, als Popup ohne automatische Anmeldung", async () => {
    const { google, session } = ready();
    await session.show("web-id", "erster Platz", button, () => {});
    await session.show("web-id", "zweiter Platz", button, () => {});
    assert.equal(google.configs.length, 1);
    assert.equal(google.configs[0].client_id, "web-id");
    assert.equal(google.configs[0].ux_mode, "popup");
    assert.equal(google.configs[0].auto_select, false);
    assert.deepEqual(
      google.buttons.map((b) => b.parent),
      ["erster Platz", "zweiter Platz"],
    );
    await session.show("andere-id", "dritter Platz", button, () => {});
    assert.equal(google.configs.length, 2);
  });

  it("gibt das ID-Token an den Bildschirm, der den Knopf zuletzt gezeigt hat", async () => {
    const { google, session } = ready();
    const first: (string | null)[] = [];
    const second: (string | null)[] = [];
    await session.show("web-id", "Platz", button, (token) => first.push(token));
    await session.show("web-id", "Platz", button, (token) => second.push(token));
    google.answer("id-token");
    assert.deepEqual(first, []);
    assert.deepEqual(second, ["id-token"]);
  });

  it("meldet null, wenn Google kein Token mitschickt", async () => {
    const { google, session } = ready();
    const tokens: (string | null)[] = [];
    await session.show("web-id", "Platz", button, (token) => tokens.push(token));
    google.answer();
    google.answer("");
    assert.deepEqual(tokens, [null, null]);
  });

  it("verliert späte Antworten von Google, wenn der Bildschirm weg ist", async () => {
    const { google, session } = ready();
    const tokens: (string | null)[] = [];
    const receive = (token: string | null) => tokens.push(token);
    await session.show("web-id", "Platz", button, receive);
    session.hide(receive);
    google.answer("zu-spaet");
    assert.deepEqual(tokens, []);
  });
});

describe("Satz unter dem Knopf „Mit Google anmelden“ (Benjamins Antwort 6 vom 10.12.2026)", () => {
  // Das Tippen gilt als Einwilligung ins Laden des Anmeldefensters (Datenschutzerklärung B2, Art. 6 Abs. 1 lit. a
  // DSGVO) – dafür muss vorher dastehen, was dabei passiert: Erst nach dem Tippen lädt das Fenster, und Google erfährt
  // dabei die IP-Adresse. Den Link zur Datenschutzerklärung hängt components/GoogleSignIn.tsx an.
  it("sagt in jeder Sprache, dass erst das Tippen das Fenster von Google lädt und Google dabei die IP-Adresse erfährt", () => {
    for (const language of UI_LANGUAGES) {
      const hint = translate(language, "account.googleHint");
      assert.match(hint, /Google/, `${language}: ${hint}`);
      assert.match(hint, /\bIP\b/, `${language}: ${hint}`);
    }
    assert.equal(translate("de", "account.googleHint"), "Erst wenn du tippst, lädt die App das Anmeldefenster von Google. Google erfährt dabei deine IP-Adresse.");
  });
});
