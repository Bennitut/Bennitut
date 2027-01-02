import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DICTIONARIES, UI_LANGUAGES } from "../src/i18n";
import {
  householdAccess,
  householdLimits,
  householdErrorKey,
  inviteFromLink,
  joinLinkView,
  leaveOutcome,
  memberActions,
  normalizeInviteCode,
  readHousehold,
  readInvite,
  recipeSourceKey,
  stopsHouseholdAction,
  webInviteLink,
  type Household,
} from "../src/lib/household";

// Haushalt im Profil (V5.8 Teil 3): was die Karte „🏠 Haushalt“ vom Server liest und anbietet.

const member = (id: string, role: "owner" | "member", joinedAt: string, you = false) => ({ id, name: `Konto ${id}`, role, joinedAt, ...(you ? { you: true } : {}) });

const serverHousehold = {
  id: "h-1",
  createdAt: "2027-01-02T08:00:00.000Z",
  role: "owner",
  members: [member("a", "owner", "2027-01-02T08:00:00.000Z", true), member("b", "member", "2027-01-03T09:30:00.000Z")],
  invites: [{ id: "i-1", createdAt: "2027-01-02T10:00:00.000Z", expiresAt: "2027-01-09T10:00:00.000Z" }],
};

const household = (): Household => readHousehold({ household: serverHousehold }) as Household;

describe("Haushalt: Grenzen aus /api/health", () => {
  it("liest die Grenzen eines Servers, der Haushalte kennt", () => {
    assert.deepEqual(householdLimits({ ok: true, household: { maxMembers: 10, inviteDays: 7 } }), { maxMembers: 10, inviteDays: 7 });
  });

  it("kennt ein älterer Server keine Haushalte oder antwortet er nicht, gibt es keine", () => {
    assert.equal(householdLimits({ ok: true }), null);
    assert.equal(householdLimits(null), null);
    assert.equal(householdLimits(undefined), null);
  });

  it("nimmt unlesbare Grenzen nicht", () => {
    for (const household of [null, "ja", {}, { maxMembers: "10", inviteDays: 7 }, { maxMembers: 0, inviteDays: 7 }, { maxMembers: 10, inviteDays: -1 }, { maxMembers: 2.5, inviteDays: 7 }]) {
      assert.equal(householdLimits({ ok: true, household } as never), null, JSON.stringify(household));
    }
  });
});

describe("Haushalt: wann die Karte was zeigt", () => {
  const limits = { maxMembers: 10, inviteDays: 7 };

  it("nur mit Server, Konto und einem Server, der Haushalte kennt", () => {
    assert.equal(householdAccess({ server: false, signedIn: true, limits, syncStatus: "on" }), "hidden");
    assert.equal(householdAccess({ server: true, signedIn: false, limits, syncStatus: "on" }), "hidden");
    assert.equal(householdAccess({ server: true, signedIn: true, limits: null, syncStatus: "on" }), "hidden");
  });

  it("fragt vorher nach der Einwilligung in den Abgleich – auch nach einem Nein", () => {
    assert.equal(householdAccess({ server: true, signedIn: true, limits, syncStatus: "unasked" }), "consent");
    assert.equal(householdAccess({ server: true, signedIn: true, limits, syncStatus: "off" }), "consent");
  });

  it("mit Einwilligung geht alles", () => {
    assert.equal(householdAccess({ server: true, signedIn: true, limits, syncStatus: "on" }), "ready");
  });
});

describe("Haushalt: Antwort von GET und POST /api/household", () => {
  it("ohne Haushalt null", () => {
    assert.equal(readHousehold({ household: null }), null);
  });

  it("liest Mitglieder und offene Einladungen; nur das eigene Mitglied ist „du“", () => {
    const h = household();
    assert.equal(h.id, "h-1");
    assert.equal(h.role, "owner");
    assert.deepEqual(
      h.members.map((m) => [m.id, m.role, m.you]),
      [
        ["a", "owner", true],
        ["b", "member", false],
      ],
    );
    assert.equal(h.members[1].name, "Konto b");
    assert.deepEqual(h.invites, serverHousehold.invites);
  });

  it("Mitglieder sehen keine Einladungen", () => {
    const { invites: _invites, ...forMember } = serverHousehold;
    const h = readHousehold({ household: { ...forMember, role: "member", members: [member("a", "owner", "2027-01-02T08:00:00.000Z"), member("b", "member", "2027-01-03T09:30:00.000Z", true)] } });
    assert.deepEqual(h?.invites, []);
    assert.equal(h?.role, "member");
  });

  it("unlesbare Antworten sind undefined statt „kein Haushalt“ – sonst böte die Karte das Anlegen an", () => {
    const broken = [
      null,
      "h-1",
      {},
      { household: "h-1" },
      { household: { ...serverHousehold, id: 7 } },
      { household: { ...serverHousehold, role: "admin" } },
      { household: { ...serverHousehold, members: "alle" } },
      { household: { ...serverHousehold, members: [] } },
      { household: { ...serverHousehold, members: [{ ...serverHousehold.members[0], name: 3 }] } },
      { household: { ...serverHousehold, members: [{ ...serverHousehold.members[0], role: "chef" }] } },
      // Ohne eigenes Mitglied kann die Karte nicht sagen, wer „du“ ist.
      { household: { ...serverHousehold, members: [member("b", "member", "2027-01-03T09:30:00.000Z")] } },
      { household: { ...serverHousehold, invites: [{ id: "i-1", createdAt: "gestern", expiresAt: "2027-01-09T10:00:00.000Z" }] } },
    ];
    for (const raw of broken) assert.equal(readHousehold(raw), undefined, JSON.stringify(raw));
  });
});

describe("Haushalt: neue Einladung (POST /api/household/invites)", () => {
  it("liest Code und Einladung", () => {
    const invite = { id: "i-2", createdAt: "2027-01-02T10:00:00.000Z", expiresAt: "2027-01-09T10:00:00.000Z" };
    assert.deepEqual(readInvite({ code: "ABCDE-FGHJK", invite }), { code: "ABCDE-FGHJK", invite });
  });

  it("ohne lesbaren Code keine Einladung", () => {
    const invite = { id: "i-2", createdAt: "2027-01-02T10:00:00.000Z", expiresAt: "2027-01-09T10:00:00.000Z" };
    for (const raw of [null, {}, { code: "ABCDE-FGHJK" }, { code: 12, invite }, { code: "ABC", invite }, { code: "ABCDE-FGHJK", invite: { id: "i-2" } }]) {
      assert.equal(readInvite(raw), null, JSON.stringify(raw));
    }
  });
});

describe("Haushalt: Einladungscode eintippen oder einfügen", () => {
  it("nimmt den Code mit und ohne Bindestrich, klein und mit Leerzeichen", () => {
    for (const input of ["ABCDE-FGHJK", "abcde-fghjk", " ABCDE FGHJK ", "ABCDEFGHJK", "abcde – fghjk"]) {
      assert.equal(normalizeInviteCode(input), "ABCDE-FGHJK", input);
    }
  });

  it("findet den Code in einem eingefügten Link oder in der geteilten Nachricht", () => {
    assert.equal(normalizeInviteCode("https://bennitut.github.io/Bennitut/household?code=XYZ23-45678"), "XYZ23-45678");
    assert.equal(normalizeInviteCode("foodtracker://household?code=xyz2345678&x=1"), "XYZ23-45678");
    assert.equal(normalizeInviteCode("Komm in meinen Haushalt bei FoodTracker: Code QRSTU-VWXYZ, 7 Tage gültig."), "QRSTU-VWXYZ");
  });

  it("nimmt keine Zeichen, die in Codes nicht vorkommen (I, O, 0, 1), und keine falsche Länge", () => {
    for (const input of ["", "ABCDE-FGHJ", "ABCDE-FGHJKL", "ABCDE-FGHJ1", "OBCDE-FGHJK", "IBCDE-FGHJK", "0BCDE-FGHJK", "Hallo", "ABCDE-FGH!K"]) {
      assert.equal(normalizeInviteCode(input), null, input);
    }
  });
});

describe("Haushalt: Link zum Beitreten (V5.8 Teil 3b)", () => {
  it("führt in der Web-Version auf die eigene Adresse samt Unterpfad", () => {
    assert.equal(webInviteLink("https://bennitut.github.io", "/Bennitut", "ABCDE-FGHJK"), "https://bennitut.github.io/Bennitut/household?code=ABCDE-FGHJK");
    assert.equal(webInviteLink("http://127.0.0.1:8081", "", "ABCDE-FGHJK"), "http://127.0.0.1:8081/household?code=ABCDE-FGHJK");
    assert.equal(webInviteLink("http://localhost:8081", undefined, "ABCDE-FGHJK"), "http://localhost:8081/household?code=ABCDE-FGHJK");
  });

  it("verträgt Schrägstriche am Ende und einen Unterpfad ohne führenden", () => {
    assert.equal(webInviteLink("https://bennitut.github.io/", "/Bennitut/", "ABCDE-FGHJK"), "https://bennitut.github.io/Bennitut/household?code=ABCDE-FGHJK");
    assert.equal(webInviteLink("https://bennitut.github.io", "Bennitut", "ABCDE-FGHJK"), "https://bennitut.github.io/Bennitut/household?code=ABCDE-FGHJK");
    assert.equal(webInviteLink("https://example.org", "/", "ABCDE-FGHJK"), "https://example.org/household?code=ABCDE-FGHJK");
  });

  it("führt wieder zum Code – eingefügt ins Feld wie geöffnet", () => {
    const web = webInviteLink("https://bennitut.github.io", "/Bennitut", "ABCDE-FGHJK");
    for (const link of [web, "exp://192.168.1.23:8081/--/household?code=ABCDE-FGHJK", "foodtracker://household?code=ABCDE-FGHJK"]) {
      assert.equal(normalizeInviteCode(link), "ABCDE-FGHJK", link);
    }
    assert.deepEqual(inviteFromLink(new URL(web).searchParams.get("code") ?? undefined), { code: "ABCDE-FGHJK", invalid: false });
  });

  it("die geteilte Einladung nennt Link und Code – in allen fünf Sprachen", () => {
    for (const language of UI_LANGUAGES) {
      const text = DICTIONARIES[language].household.shareText;
      for (const placeholder of ["{link}", "{code}", "{date}"]) assert.ok(text.includes(placeholder), `${language}: ${placeholder} fehlt`);
    }
  });
});

describe("Haushalt: Code aus dem geöffneten Link", () => {
  it("nimmt den Code aus dem Link, auch klein oder mit Leerzeichen", () => {
    for (const param of ["ABCDE-FGHJK", " abcde fghjk ", "ABCDEFGHJK"]) {
      assert.deepEqual(inviteFromLink(param), { code: "ABCDE-FGHJK", invalid: false }, param);
    }
  });

  it("ohne Code im Link ist nichts falsch", () => {
    assert.deepEqual(inviteFromLink(undefined), { code: null, invalid: false });
    assert.deepEqual(inviteFromLink([]), { code: null, invalid: false });
  });

  it("nimmt bei doppelter Angabe die erste", () => {
    assert.deepEqual(inviteFromLink(["ABCDE-FGHJK", "QRSTU-VWXYZ"]), { code: "ABCDE-FGHJK", invalid: false });
  });

  it("trägt nur einen echten Code ein – alles andere meldet die Seite", () => {
    for (const param of ["", "ABC", "ABCDE-FGHJ1", "<script>alert(1)</script>", "Komm ABCDE-FGHJK", "https://x.example/household?code=ABCDE-FGHJK", "A".repeat(500)]) {
      assert.deepEqual(inviteFromLink(param), { code: null, invalid: true }, param.slice(0, 40));
    }
  });
});

describe("Haushalt: was die Seite zum Link zeigt", () => {
  const health = { ok: true, household: { maxMembers: 10, inviteDays: 7 } };

  it("wartet, bis Server-Adresse und Anmeldung geladen sind", () => {
    assert.equal(joinLinkView({ ready: false, server: true, signedIn: true, health }), "loading");
  });

  it("ohne Server „Bald verfügbar“", () => {
    assert.equal(joinLinkView({ ready: true, server: false, signedIn: false, health: undefined }), "noServer");
  });

  it("prüft erst, ob der Server Haushalte kennt – vorher keine Anmeldung ins Leere", () => {
    assert.equal(joinLinkView({ ready: true, server: true, signedIn: false, health: undefined }), "checking");
    assert.equal(joinLinkView({ ready: true, server: true, signedIn: false, health: null }), "offline");
    assert.equal(joinLinkView({ ready: true, server: true, signedIn: true, health: null }), "offline");
    assert.equal(joinLinkView({ ready: true, server: true, signedIn: false, health: { ok: true } }), "unsupported");
    assert.equal(joinLinkView({ ready: true, server: true, signedIn: true, health: { ok: true } }), "unsupported");
  });

  it("ohne Konto erst anmelden oder registrieren, mit Konto die Karte", () => {
    assert.equal(joinLinkView({ ready: true, server: true, signedIn: false, health }), "signIn");
    assert.equal(joinLinkView({ ready: true, server: true, signedIn: true, health }), "card");
  });
});

describe("Haushalt: was man bei einem Mitglied tun kann", () => {
  it("die Verwaltung entfernt andere und übergibt an sie", () => {
    const h = household();
    assert.deepEqual(memberActions(h, h.members[1]), { remove: true, handOver: true });
  });

  it("sich selbst entfernt man nicht – dafür gibt es „Haushalt verlassen“", () => {
    const h = household();
    assert.deepEqual(memberActions(h, h.members[0]), { remove: false, handOver: false });
  });

  it("Mitglieder können nichts bei anderen tun", () => {
    const h = readHousehold({
      household: { ...serverHousehold, role: "member", members: [member("a", "owner", "2027-01-02T08:00:00.000Z"), member("b", "member", "2027-01-03T09:30:00.000Z", true), member("c", "member", "2027-01-04T09:30:00.000Z")] },
    }) as Household;
    for (const m of h.members) assert.deepEqual(memberActions(h, m), { remove: false, handOver: false }, m.id);
  });
});

describe("Haushalt: was beim Verlassen geschieht", () => {
  it("das letzte Mitglied löscht den Haushalt", () => {
    const alone = readHousehold({ household: { ...serverHousehold, members: [serverHousehold.members[0]] } }) as Household;
    assert.deepEqual(leaveOutcome(alone), { kind: "last" });
  });

  it("geht die Verwaltung, übernimmt, wer am längsten dabei ist", () => {
    const h = readHousehold({
      household: {
        ...serverHousehold,
        members: [member("a", "owner", "2027-01-02T08:00:00.000Z", true), member("c", "member", "2027-01-05T09:30:00.000Z"), member("b", "member", "2027-01-03T09:30:00.000Z")],
      },
    }) as Household;
    assert.deepEqual(leaveOutcome(h), { kind: "handOver", to: "Konto b" });
  });

  it("ein Mitglied geht einfach", () => {
    const h = readHousehold({ household: { ...serverHousehold, role: "member", members: [member("a", "owner", "2027-01-02T08:00:00.000Z"), member("b", "member", "2027-01-03T09:30:00.000Z", true)] } }) as Household;
    assert.deepEqual(leaveOutcome(h), { kind: "member" });
  });
});

describe("Haushalt: eigene Meldungen beim Anlegen und Beitreten", () => {
  it("passt „mitnehmen“ nicht mehr in den Haushalt, weist die Meldung auf „ersetzen“ hin", () => {
    assert.equal(householdErrorKey("sync_full", "bring"), "household.joinTooMuch");
  });

  it("fehlt die Einwilligung in den Abgleich (Widerruf auf einem anderen Gerät), sagt sie es", () => {
    assert.equal(householdErrorKey("consent_required", "bring"), "household.consentMissing");
    assert.equal(householdErrorKey("consent_required", "replace"), "household.consentMissing");
    assert.equal(householdErrorKey("consent_required"), "household.consentMissing");
  });

  it("sonst die allgemeine Meldung zum Fehler", () => {
    assert.equal(householdErrorKey("sync_full", "replace"), null);
    assert.equal(householdErrorKey("household_invalid_code", "bring"), null);
    assert.equal(householdErrorKey("network", "replace"), null);
    assert.equal(householdErrorKey("sync_full"), null);
  });
});

describe("Haushalt: Abgleich vor dem Anlegen, Beitreten und Gehen (V5.8 Teil 4a)", () => {
  it("hält die Aktion auf, wenn der Abgleich ohne Verbindung, ohne Einwilligung oder ohne Sitzung scheitert", () => {
    assert.equal(stopsHouseholdAction("network"), true);
    assert.equal(stopsHouseholdAction(null), true, "unerwartete Antwort, etwa die Seite eines Proxys");
    assert.equal(stopsHouseholdAction("consent_required"), true);
    assert.equal(stopsHouseholdAction("auth_required"), true);
    assert.equal(stopsHouseholdAction("auth_expired"), true);
    assert.equal(stopsHouseholdAction("rate_limited"), true, "gleich noch einmal versuchen");
  });

  it("lässt sie zu, wenn der Server den Abgleich selbst ablehnt – sonst käme man aus einem vollen Haushalt nie heraus", () => {
    assert.equal(stopsHouseholdAction("sync_full"), false);
    assert.equal(stopsHouseholdAction("invalid_request"), false);
    assert.equal(stopsHouseholdAction("internal"), false);
  });
});

describe("Haushalt: Rezepte anderer im gemeinsamen Plan (V5.8 Teil 4b)", () => {
  const source = (kind: "eigen" | "import" | "ki" | "katalog") => ({ source: { kind } }) as Parameters<typeof recipeSourceKey>[0];

  it("nennt ein eigenes Rezept eines anderen „Aus dem gemeinsamen Plan“ statt „Eigenes Rezept“", () => {
    assert.equal(recipeSourceKey(source("eigen"), true), "eigen");
    assert.equal(recipeSourceKey(source("eigen"), false), "shared");
    assert.equal(recipeSourceKey(source("import"), false), "import", "importiert bleibt importiert – mit dem Link zum Beitrag");
    assert.equal(recipeSourceKey(source("ki"), false), "ki");
    assert.equal(recipeSourceKey(source("katalog"), false), "katalog");
  });

  it("hat den Text dafür in allen Sprachen", () => {
    for (const language of UI_LANGUAGES) assert.ok(DICTIONARIES[language].recipes.sources.shared.length > 0, language);
    assert.equal(DICTIONARIES.de.recipes.sources.shared, "Aus dem gemeinsamen Plan");
  });
});
