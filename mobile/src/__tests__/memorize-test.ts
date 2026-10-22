import { hiddenAt } from '@/lib/memorize';

const hidden = (n: number, level: number) => Array.from({ length: n }, (_, i) => i).filter((i) => hiddenAt(i, level));

describe('memorizing a verse', () => {
  test('each level hides more words, from none to all', () => {
    expect(hidden(12, 0)).toEqual([]);
    expect(hidden(12, 1)).toEqual([3, 7, 11]);
    expect(hidden(12, 2)).toEqual([2, 5, 8, 11]);
    expect(hidden(12, 3)).toEqual([1, 3, 5, 7, 9, 11]);
    expect(hidden(12, 4)).toHaveLength(12);
    for (let l = 0; l < 4; l++) expect(hidden(30, l + 1).length).toBeGreaterThan(hidden(30, l).length);
  });
});
