/**
 * Rückfrage vor einer Aktion, die sich nicht rückgängig machen lässt (Löschen, Ausblenden, Sperren). In der App fragt
 * Alert.alert; im Browser ist Alert.alert in react-native-web eine leere Funktion – dort fragt window.confirm. Ohne
 * react-native, damit die Tests ohne native Module laufen; die Anbindung an die Plattform steht in confirmDialog.ts.
 */
export type ConfirmRequest = {
  title: string;
  /** Text unter dem Titel, z. B. der Name des Rezepts. */
  message?: string;
  /** Beschriftung des roten Knopfs, z. B. „Löschen“. */
  confirm: string;
  cancel: string;
};

type AlertButton = { text: string; style: "cancel" | "destructive"; onPress?: () => void };
type AlertOptions = { cancelable: boolean; onDismiss?: () => void };

export type Dialogs =
  | { kind: "browser"; confirm: (text: string) => boolean }
  | { kind: "alert"; alert: (title: string, message: string, buttons: AlertButton[], options: AlertOptions) => void };

/** Fragt nach und liefert true, wenn der rote Knopf gewählt wurde. Abbrechen, Wegtippen und Fehler heißen Nein. */
export function askToConfirm(dialogs: Dialogs, { title, message, confirm, cancel }: ConfirmRequest): Promise<boolean> {
  if (dialogs.kind === "browser") {
    try {
      return Promise.resolve(dialogs.confirm(message ? `${title}\n\n${message}` : title));
    } catch {
      // Manche eingebetteten Seiten verbieten Rückfragen – dann lieber nichts löschen.
      return Promise.resolve(false);
    }
  }
  return new Promise((resolve) =>
    dialogs.alert(
      title,
      message ?? "",
      [
        { text: cancel, style: "cancel", onPress: () => resolve(false) },
        { text: confirm, style: "destructive", onPress: () => resolve(true) },
      ],
      // Android: Tippen neben den Dialog schließt ihn ohne Knopf.
      { cancelable: true, onDismiss: () => resolve(false) },
    ),
  );
}
