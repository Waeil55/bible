// Whether the reader allowed their questions to go to the helper server's AI (OpenAI). App Store rule 5.1.2(i):
// ask before anything is shared with a third-party AI. Kept on this device only, never synced to the account.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { Alert, Platform } from 'react-native';

export type AiChoice = 'yes' | 'no' | null;

const KEY = 'agape.aiConsent';
let choice: AiChoice = null;
let loading: Promise<AiChoice> | null = null;
const listeners = new Set<() => void>();

function load(): Promise<AiChoice> {
  if (!loading) {
    loading = AsyncStorage.getItem(KEY)
      .then((v) => (v === 'yes' || v === 'no' ? v : null))
      .catch(() => null)
      .then((v) => {
        if (choice === null) choice = v;
        listeners.forEach((l) => l());
        return choice;
      });
  }
  return loading;
}

export function setAiChoice(v: Exclude<AiChoice, null>) {
  choice = v;
  listeners.forEach((l) => l());
  void AsyncStorage.setItem(KEY, v).catch(() => undefined);
}

/** The saved choice, read without asking (null until the reader has answered). */
export function aiChoiceNow(): Promise<AiChoice> {
  return choice !== null ? Promise.resolve(choice) : load();
}

/** The saved choice (null until the reader has answered). */
export function useAiChoice(): AiChoice {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      void load();
      return () => listeners.delete(cb);
    },
    () => choice,
    () => choice,
  );
}

/** The saved choice, or the reader's answer to the question (asked once). */
export async function aiAllowed(text: { title: string; body: string; allow: string; deny: string }): Promise<boolean> {
  const saved = await load();
  if (saved) return saved === 'yes';
  const yes = await new Promise<boolean>((resolve) => {
    if (Platform.OS === 'web') {
      // the web preview only (Alert has no buttons there)
      resolve(typeof globalThis.confirm === 'function' ? globalThis.confirm(`${text.title}\n\n${text.body}`) : false);
      return;
    }
    Alert.alert(text.title, text.body, [
      { text: text.deny, style: 'cancel', onPress: () => resolve(false) },
      { text: text.allow, onPress: () => resolve(true) },
    ], { cancelable: false });
  });
  setAiChoice(yes ? 'yes' : 'no');
  return yes;
}
