import AsyncStorage from '@react-native-async-storage/async-storage';

import { Appearance } from 'react-native';

import * as auth from '@/lib/auth';
import { block, completeSetup, flushSaved, getState, loadState, overlay, setPrefs, setReadLang, setSameLang, setState, syncDown, unblock } from '@/lib/store';

describe('saved settings over the defaults', () => {
  const def = { readLang: 'ar', version: '', fontScale: 1, keepAwake: true, plan: null as null | { id: string } };

  test('saved values replace the defaults', () => {
    expect(overlay(def, { readLang: 'en', version: 'de', fontScale: 1.2, plan: { id: 'year' } })).toEqual({ readLang: 'en', version: 'de', fontScale: 1.2, keepAwake: true, plan: { id: 'year' } });
  });

  test('an empty or wrongly typed saved value keeps the default (it once crashed the reader)', () => {
    expect(overlay(def, { readLang: null, version: null, fontScale: '1.2', keepAwake: 'yes' })).toEqual(def);
  });

  test('a saved value that is not a set of settings is ignored', () => {
    expect(overlay(def, null)).toEqual(def);
    expect(overlay(def, ['en'])).toEqual(def);
    expect(overlay(def, 'en')).toEqual(def);
  });
});

describe('first-run setup and saved app text size', () => {
  test('a fresh install asks for setup and keeps the selected language, font and size', async () => {
    await AsyncStorage.clear();
    await loadState();
    expect(getState().prefs).toMatchObject({ setupComplete: false, uiFontScale: 1.15 });

    await completeSetup({ uiLang: 'ar', readLang: 'ar', exLang: 'ar', readFont: 'manuscript', uiFontScale: 1.3 });

    expect(getState().prefs).toMatchObject({ setupComplete: true, uiLang: 'ar', readLang: 'ar', exLang: 'ar', readFont: 'manuscript', uiFontScale: 1.3 });
    expect(JSON.parse((await AsyncStorage.getItem('agape.prefs')) || '{}')).toMatchObject({ setupComplete: true, readFont: 'manuscript', uiFontScale: 1.3 });
  });

  test('an existing install is not sent through first-run setup again', async () => {
    await AsyncStorage.clear();
    await AsyncStorage.setItem('agape.prefs', JSON.stringify({ readLang: 'en', uiFontScale: 1.25 }));
    await loadState();
    expect(getState().prefs).toMatchObject({ setupComplete: true, uiFontScale: 1.25 });
  });

  test('a legacy per-device AI key is removed from saved preferences', async () => {
    await AsyncStorage.clear();
    await AsyncStorage.setItem('agape.prefs', JSON.stringify({ setupComplete: true, geminiKey: 'old-device-key' }));
    await loadState();
    expect(getState().prefs).not.toHaveProperty('geminiKey');
    await flushSaved();
    expect(JSON.parse((await AsyncStorage.getItem('agape.prefs')) || '{}')).not.toHaveProperty('geminiKey');
  });
});

describe('one language for the whole app', () => {
  test('choosing the reading language sets the menus and explanations too', () => {
    setPrefs({ uiLang: 'en', readLang: 'en', exLang: 'en', sameLang: true });
    setReadLang('ar');
    expect(getState().prefs).toMatchObject({ readLang: 'ar', uiLang: 'ar', exLang: 'ar' });
  });

  test('turned off, each language is chosen on its own', () => {
    setPrefs({ uiLang: 'en', readLang: 'en', exLang: 'en', sameLang: true });
    setSameLang(false);
    setReadLang('ar');
    expect(getState().prefs).toMatchObject({ readLang: 'ar', uiLang: 'en', exLang: 'en', sameLang: false });
    setSameLang(true);
    expect(getState().prefs).toMatchObject({ readLang: 'ar', uiLang: 'ar', exLang: 'ar', sameLang: true });
  });

  test('settings saved before this option follow the reading language once', async () => {
    await AsyncStorage.setItem('agape.prefs', JSON.stringify({ uiLang: 'en', readLang: 'ar', exLang: 'en' }));
    await loadState();
    expect(getState().prefs).toMatchObject({ readLang: 'ar', uiLang: 'ar', exLang: 'ar', sameLang: true });
    // saved with the option: a separate choice is kept
    await AsyncStorage.setItem('agape.prefs', JSON.stringify({ uiLang: 'en', readLang: 'ar', exLang: 'en', sameLang: true }));
    await loadState();
    expect(getState().prefs).toMatchObject({ readLang: 'ar', uiLang: 'en', exLang: 'en' });
  });
});

describe('the one move from the white page to the parchment', () => {
  const load = async (prefs: object) => {
    await AsyncStorage.setItem('agape.prefs', JSON.stringify(prefs));
    await loadState();
    return getState().prefs;
  };
  afterEach(() => {
    jest.restoreAllMocks();
    setState({ session: null });
  });

  test('a phone left on the white page moves, and it is kept', async () => {
    expect(await load({ theme: 'light' })).toMatchObject({ theme: 'classic', parchmentOnce: true });
    await new Promise((r) => setTimeout(r, 350));
    expect(JSON.parse((await AsyncStorage.getItem('agape.prefs')) || '{}')).toMatchObject({ theme: 'classic', parchmentOnce: true });
  });

  test('choosing white afterwards stays', async () => {
    expect((await load({ theme: 'light', parchmentOnce: true })).theme).toBe('light');
  });

  test('following the phone: moves on a light phone, not on a dark one', async () => {
    jest.spyOn(Appearance, 'getColorScheme').mockReturnValue('light');
    expect((await load({ theme: 'system' })).theme).toBe('classic');
    jest.spyOn(Appearance, 'getColorScheme').mockReturnValue('dark');
    expect((await load({ theme: 'system' })).theme).toBe('system');
  });

  test('dark and classic stay as they are', async () => {
    expect((await load({ theme: 'dark' })).theme).toBe('dark');
    expect((await load({ theme: 'classic' })).theme).toBe('classic');
  });

  test('an account saved before the move cannot bring white back, and the rest of it still comes', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    const session = { userId: 'u' } as unknown as auth.Session;
    jest.spyOn(auth, 'restore').mockResolvedValue(session);
    jest.spyOn(auth, 'fresh').mockResolvedValue(session);
    jest.spyOn(auth, 'push').mockResolvedValue(undefined);
    const pull = jest.spyOn(auth, 'pull').mockResolvedValue({ data: { prefs: { theme: 'light', fontScale: 1.3 } } } as never);
    await load({ theme: 'light' });
    await syncDown();
    expect(getState().prefs).toMatchObject({ theme: 'classic', fontScale: 1.3, parchmentOnce: true });
    // one saved after it is a choice
    pull.mockResolvedValue({ data: { prefs: { theme: 'light', parchmentOnce: true } } } as never);
    await syncDown();
    expect(getState().prefs.theme).toBe('light');
    // and dark comes through either way
    pull.mockResolvedValue({ data: { prefs: { theme: 'dark' } } } as never);
    await syncDown();
    expect(getState().prefs.theme).toBe('dark');
    jest.clearAllTimers();
    jest.useRealTimers();
  });
});

describe('blocking a person', () => {
  test('blocked people are kept with their names, saved, and can be unblocked one by one', async () => {
    block('u1', 'Mina');
    block('u2', 'Mariam');
    block('', 'nobody');
    expect(getState().prefs.blocked).toEqual({ u1: 'Mina', u2: 'Mariam' });
    unblock('u1');
    expect(getState().prefs.blocked).toEqual({ u2: 'Mariam' });
    await new Promise((r) => setTimeout(r, 400)); // the store saves 300 ms after the last change
    expect(JSON.parse((await AsyncStorage.getItem('agape.prefs')) || '{}').blocked).toEqual({ u2: 'Mariam' });
  });

  test('settings saved before blocking existed start with nobody blocked', async () => {
    await AsyncStorage.setItem('agape.prefs', JSON.stringify({ uiLang: 'en', readLang: 'en', exLang: 'en', sameLang: true }));
    await loadState();
    expect(getState().prefs.blocked).toEqual({});
  });
});
