import { addDays, dayLabel, iso, parseDay, PLAN_DAYS, planChapters, planDays, planStatus, PLANS, streak } from '@/lib/plans';
import type { Book } from '@/lib/types';

const book = (id: string, testament: Book['testament'], chapters: number): Book => ({ id, testament, chapters, ar: id, en: id }) as Book;
const BOOKS: Book[] = [
  book('Gen', 'OT', 50), book('Exod', 'OT', 40), book('Ps', 'OT', 150), book('Prov', 'OT', 31),
  book('Tob', 'DC', 14), book('Matt', 'NT', 28), book('Mark', 'NT', 16), book('Luke', 'NT', 24), book('John', 'NT', 21), book('Rom', 'NT', 16),
];

describe('reading plans', () => {
  test('every plan spreads all its chapters over its days, in order, with none lost or repeated', () => {
    for (const id of PLANS) {
      const all = planChapters(id, BOOKS);
      const days = planDays(id, BOOKS);
      expect(days).toHaveLength(PLAN_DAYS[id]);
      expect(days.flat()).toEqual(all);
    }
  });

  test('the whole-Bible plan reads the deuterocanon after the Old Testament and before the New', () => {
    const ids = planChapters('all', [book('Matt', 'NT', 1), book('Tob', 'DC', 1), book('Gen', 'OT', 1)]).map(([b]) => b);
    expect(ids).toEqual(['Gen', 'Tob', 'Matt']);
  });

  test('the Gospels plan holds only the four Gospels', () => {
    expect([...new Set(planChapters('gospels', BOOKS).map(([b]) => b))]).toEqual(['Matt', 'Mark', 'Luke', 'John']);
  });

  test('status: today, progress, missed days and where to continue', () => {
    const days = planDays('gospels', BOOKS);
    const now = new Date(2026, 9, 22, 15, 0);
    const plan = { start: '2026-10-20', done: { 0: true as const }, read: {} as Record<string, true> };
    const s = planStatus(plan, days, now);
    expect(s.today).toBe(2);
    expect(s.doneCount).toBe(1);
    expect(s.missed).toEqual([1]);
    expect(s.firstUnread).toEqual(days[1][0]);
    expect(s.finished).toBe(false);
  });

  test('a plan that starts tomorrow is on day 1 and not behind', () => {
    const now = new Date(2026, 9, 22);
    const s = planStatus({ start: '2026-10-23', done: {}, read: {} }, planDays('ps', BOOKS), now);
    expect(s.raw).toBe(-1);
    expect(s.today).toBe(0);
    expect(s.missed).toEqual([]);
  });

  test('day labels join consecutive chapters of a book', () => {
    expect(dayLabel([['Gen', 1], ['Gen', 2], ['Gen', 3], ['Exod', 1]], 'en', (b) => b)).toBe('Gen 1–3, Exod 1');
    expect(dayLabel([['Gen', 5], ['Gen', 7]], 'ar', (b) => b)).toBe('Gen 5، Gen 7');
  });
});

describe('dates and the reading streak', () => {
  test('parseDay and iso round-trip a calendar day', () => {
    expect(iso(parseDay('2026-03-29'))).toBe('2026-03-29');
    expect(iso(addDays(parseDay('2026-12-31'), 1))).toBe('2027-01-01');
  });

  test('a streak counts back from today, or from yesterday when today is not read yet', () => {
    const now = new Date(2026, 9, 22, 9);
    expect(streak({ '2026-10-22': 1, '2026-10-21': 2, '2026-10-20': 1 }, now)).toBe(3);
    expect(streak({ '2026-10-21': 1, '2026-10-20': 1 }, now)).toBe(2);
    expect(streak({ '2026-10-22': 1, '2026-10-20': 1 }, now)).toBe(1);
    expect(streak({ '2026-10-19': 1 }, now)).toBe(0);
    expect(streak(undefined, now)).toBe(0);
  });
});
