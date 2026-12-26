import { Alert, Platform } from "react-native";
import { askToConfirm, type ConfirmRequest, type Dialogs } from "./confirm";

const dialogs: Dialogs =
  Platform.OS === "web"
    ? { kind: "browser", confirm: (text) => globalThis.confirm(text) }
    : { kind: "alert", alert: (title, message, buttons, options) => Alert.alert(title, message, buttons, options) };

/**
 * Rückfrage vor dem Löschen und Ähnlichem, auch im Browser (dort ist Alert.alert leer). Statt Alert.alert direkt immer
 * diese Funktion nehmen – ein Test in test/confirm.test.ts achtet darauf.
 */
export const confirmAction = (request: ConfirmRequest): Promise<boolean> => askToConfirm(dialogs, request);
