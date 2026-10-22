import AsyncStorage from '@react-native-async-storage/async-storage';

import { getState, loadState, overlay, setPrefs, setReadLang, setSameLang } from '@/lib/store';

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
