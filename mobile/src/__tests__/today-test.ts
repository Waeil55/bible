import { hourAt } from '@/lib/agpeya';
import { clock } from '@/lib/player';
import { dayNumber, verseOfTheDay, VOTD_REFS } from '@/lib/votd';

describe('the verse of the day', () => {
  test('is the same all day and changes at midnight', () => {
    const morning = verseOfTheDay(new Date(2026, 9, 22, 0, 5));
    const night = verseOfTheDay(new Date(2026, 9, 22, 23, 55));
    const tomorrow = verseOfTheDay(new Date(2026, 9, 23, 0, 5));
    expect(night).toEqual(morning);
    expect(tomorrow).not.toEqual(morning);
  });

  test('every verse of the list comes once in each round of days', () => {
    const start = new Date(2026, 0, 1);
    const seen = new Set<string>();
    for (let i = 0; i < VOTD_REFS.length; i++) {
      const v = verseOfTheDay(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
      seen.add(`${v.book}.${v.chapter}.${v.verse}`);
    }
    expect(seen.size).toBe(VOTD_REFS.length);
  });

  test('day numbers count calendar days', () => {
    expect(dayNumber(new Date(2000, 0, 1, 23))).toBe(0);
    expect(dayNumber(new Date(2000, 0, 2, 1))).toBe(1);
  });
});

describe('the player and the Agpeya hour', () => {
  test('times read like a clock', () => {
    expect(clock(0)).toBe('0:00');
    expect(clock(42)).toBe('0:42');
    expect(clock(3725)).toBe('1:02:05');
    expect(clock(NaN)).toBe('0:00');
  });

  test('the prayer of the hour follows the time of day', () => {
    const at = (h: number) => hourAt(new Date(2026, 9, 22, h, 30));
    expect([at(7), at(10), at(13), at(16), at(17), at(19), at(22), at(3)]).toEqual(['prime', 'terce', 'sext', 'none', 'vespers', 'compline', 'veil', 'midnight']);
  });
});
