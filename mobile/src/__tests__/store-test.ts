import { overlay } from '@/lib/store';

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
