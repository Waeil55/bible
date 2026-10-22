// Learning a verse by heart (app/memorize.tsx): which of its words are hidden at each level.

/** Whether word i is hidden at this level: 0 none, 1 one word in four, 2 one in three, 3 every other word, 4 all. */
export function hiddenAt(i: number, level: number): boolean {
  if (level >= 4) return true;
  if (level <= 0) return false;
  const every = 5 - level;
  return i % every === every - 1;
}
