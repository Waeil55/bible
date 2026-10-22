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
      const ph = (s: string) => [...s.matchAll(/\{(\w+)(?:\|[^}]*)?\}/g)].map((m) => m[1]).sort();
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

  test('numbers take the right form of their noun', () => {
    expect([1, 2, 3, 10, 11, 15, 99, 100, 101].map((n) => t('ar', 'tracks', { n }))).toEqual([
      '1 مقطع', 'مقطعان', '3 مقاطع', '10 مقاطع', '11 مقطعًا', '15 مقطعًا', '99 مقطعًا', '100 مقطع', '101 مقطع',
    ]);
    expect([1, 2, 7].map((n) => t('en', 'tracks', { n }))).toEqual(['1 track', '2 tracks', '7 tracks']);
    expect(t('ar', 'planSize', { c: 89, d: 30 })).toBe('89 أصحاحًا · 30 يومًا');
    expect(t('en', 'planSize', { c: 1, d: 31 })).toBe('1 chapter · 31 days');
    expect(t('en', 'results', { n: 1 })).toBe('1 result');
  });

  test('placeholders are filled', () => {
    expect(t('en', 'results', { n: 3 })).toBe('3 results');
    expect(t('ar', 'dayOf', { d: 2, n: 30 })).toContain('2');
  });
});
