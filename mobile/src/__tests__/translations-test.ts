import { fontFor, isOwn, versionVerses, verseText } from '@/lib/translations';

const base = [
  { n: 1, ar: 'في البدء', en: 'In the beginning' },
  { n: 2, ar: 'وكانت الارض', en: 'And the earth' },
];

describe('translations in the reader', () => {
  test('a translation keeps its own verses, with the Arabic and English of the same number', () => {
    const v = versionVerses(base, ['Am Anfang', 'Und die Erde', 'Und Gott sprach']);
    expect(v).toHaveLength(3);
    expect(v[0]).toEqual({ n: 1, ar: 'في البدء', en: 'In the beginning', x: 'Am Anfang' });
    expect(v[2]).toEqual({ n: 3, ar: '', en: '', x: 'Und Gott sprach' });
  });

  test('a book the translation does not have gives no verses', () => {
    expect(versionVerses(base, undefined)).toEqual([]);
  });

  test('each verse shows the text of the chosen version only', () => {
    const [v] = versionVerses(base, ['Au commencement']);
    expect(verseText(v, 'fr')).toBe('Au commencement');
    expect(verseText(v, 'ar')).toBe('في البدء');
    expect(verseText(v, 'en')).toBe('In the beginning');
  });

  test('Arabic and English are the app’s own; other scripts use the system font', () => {
    expect([isOwn('ar'), isOwn('en'), isOwn('de')]).toEqual([true, true, false]);
    expect(fontFor('ar')).toBe('NotoNaskhArabic_500Medium');
    expect(fontFor('fr')).toBe('CrimsonPro_400Regular');
    expect(fontFor('he')).toBeUndefined();
    expect(fontFor('zh-Hans')).toBeUndefined();
  });
});
