// Textfelder für Einstellungen, die mit dem Konto auch von einem anderen Gerät kommen (Aufgabe 13): Wünsche im Plan und
// Anzeigename im Profil. Das Feld zeigt, was getippt wurde – auch ein Leerzeichen am Ende, das der Zustand nicht speichert
// –, und übernimmt einen neuen Wert aus dem Zustand nur, wenn er nicht von dieser Eingabe stammt: Dann kommt er vom
// Abgleich, und Weitertippen baut auf ihm auf, statt den alten Text zurückzuschreiben. Ohne react-native, damit die
// Tests in Node laufen; das Feld dazu ist `SyncedInput` in components/ui.tsx.

export interface TextDraft {
  /** Was im Feld steht. */
  text: string;
  /** Was diese Eingabe zuletzt in den Zustand geschrieben hat (beim Öffnen: der gespeicherte Wert). */
  saved: string;
}

export const draftOf = (value: string): TextDraft => ({ text: value, saved: value });

/** Getippt: `saved` ist, was davon in den Zustand geht (z. B. ohne Leerzeichen am Ende). */
export const typeText = (text: string, saved: string): TextDraft => ({ text, saved });

/** Wert im Zustand: Stammt er von dieser Eingabe, bleibt das Feld, wie es ist; sonst zeigt es ihn (dasselbe Objekt = keine Änderung). */
export function withValue(draft: TextDraft, value: string): TextDraft {
  return value === draft.saved ? draft : draftOf(value);
}
