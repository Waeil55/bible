import { chips, stringKeys, t } from '@/lib/i18n';

describe('the Arabic and English strings', () => {
  const keys = stringKeys;

  test('there are strings', () => {
    expect(keys.length).toBeGreaterThan(100);
  });

  test('every key has a non-empty Arabic and English text with the same {placeholders}', () => {
    for (const k of keys) {
      const ar = t('ar', k);
      const en = t('en', k);
      expect([k, typeof ar, typeof en]).toEqual([k, 'string', 'string']);
      expect([k, ar.trim().length > 0, en.trim().length > 0]).toEqual([k, true, true]);
      const ph = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
      expect([k, ph(ar)]).toEqual([k, ph(en)]);
    }
  });

  test('English text has no Arabic letters and Arabic text is Arabic (one language on screen)', () => {
    for (const k of keys) {
      expect([k, /[؀-ۿ]/.test(t('en', k))]).toEqual([k, false]);
    }
    expect(chips('ar').every((c) => /[؀-ۿ]/.test(c))).toBe(true);
    expect(chips('en').every((c) => !/[؀-ۿ]/.test(c))).toBe(true);
  });

  test('placeholders are filled', () => {
    expect(t('en', 'results', { n: 3 })).toBe('3 results');
    expect(t('ar', 'dayOf', { d: 2, n: 30 })).toContain('2');
  });
});
