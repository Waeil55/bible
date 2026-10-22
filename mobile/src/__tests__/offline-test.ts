import { agpeyaPack, biblePack, explanationsPack, readingsPack, synaxariumPack, translationPack } from '@/lib/offline';
import type { Book } from '@/lib/types';

const books = [{ id: 'Gen', testament: 'OT', chapters: 2, ar: '', en: '' }, { id: '1Cor', testament: 'NT', chapters: 1, ar: '', en: '' }] as Book[];

describe('offline packs', () => {
  test('the Bible: the whole text and every chapter', () => {
    expect(biblePack(books)).toEqual(['bible-text/ar.json', 'bible-text/en.json', 'chapter/Gen/1.json', 'chapter/Gen/2.json', 'chapter/1Cor/1.json']);
  });

  test('the explanations: each book introduction and every chapter', () => {
    expect(explanationsPack(books)).toEqual(['commentary/Gen/0.json', 'commentary/Gen/1.json', 'commentary/Gen/2.json', 'commentary/1Cor/0.json', 'commentary/1Cor/1.json']);
  });

  test('the Synaxarium: the 366 days of the Coptic year in each language', () => {
    const p = synaxariumPack(['ar', 'en']);
    expect(p).toHaveLength(732);
    expect(p).toContain('synaxarium/ar/13-6.json');
    expect(p).not.toContain('synaxarium/ar/13-7.json');
    expect(new Set(p).size).toBe(p.length);
  });

  test('the readings: a year from today, of the dates that exist', () => {
    const known = ['2026-10-21', '2026-10-22', '2026-10-23', '2027-10-21', '2027-10-22'];
    const p = readingsPack(['en'], known, new Date(2026, 9, 22, 18));
    expect(p).toEqual(['katameros/en/index.json', 'katameros/en/2026-10-22.json', 'katameros/en/2026-10-23.json', 'katameros/en/2027-10-21.json']);
  });

  test('the Agpeya and a translation', () => {
    expect(agpeyaPack(['ar'], ['prime', 'none'])).toEqual(['agpeya/ar.json', 'agpeya/ar/prime.json', 'agpeya/ar/none.json']);
    expect(translationPack('zh-Hans', ['Gen'])).toEqual(['text/zh-Hans/Gen.json']);
  });
});
