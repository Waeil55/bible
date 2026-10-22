// Reading plans and the reading streak: plain functions (no React, no storage), shared by the plan screen,
// the Today screen and the tests.
import type { StringKey } from './i18n';
import type { Book, Lang } from './types';

export type PlanId = 'year' | 'all' | 'nt' | 'gospels' | 'ps' | 'torah' | 'wisdom' | 'paul' | 'prophets';
export type Ch = [string, number];

export const PLANS: PlanId[] = ['year', 'all', 'nt', 'gospels', 'ps', 'torah', 'wisdom', 'paul', 'prophets'];
const PAUL = ['Rom', '1Cor', '2Cor', 'Gal', 'Eph', 'Phil', 'Col', '1Thess', '2Thess', '1Tim', '2Tim', 'Titus', 'Phlm', 'Heb'];
const PROPHETS = ['Isa', 'Jer', 'Lam', 'Ezek', 'Dan', 'Hos', 'Joel', 'Amos', 'Obad', 'Jonah', 'Mic', 'Nah', 'Hab', 'Zeph', 'Hag', 'Zech', 'Mal'];
export const PLAN_BOOKS: Record<PlanId, (b: Book) => boolean> = {
  year: (b) => b.testament === 'OT' || b.testament === 'NT',
  all: () => true,
  nt: (b) => b.testament === 'NT',
  gospels: (b) => ['Matt', 'Mark', 'Luke', 'John'].includes(b.id),
  ps: (b) => ['Ps', 'Prov'].includes(b.id),
  torah: (b) => ['Gen', 'Exod', 'Lev', 'Num', 'Deut'].includes(b.id),
  wisdom: (b) => ['Job', 'Ps', 'Prov', 'Eccl', 'Song', 'Wis', 'Sir'].includes(b.id),
  paul: (b) => PAUL.includes(b.id),
  prophets: (b) => PROPHETS.includes(b.id),
};
export const PLAN_DAYS: Record<PlanId, number> = { year: 365, all: 365, nt: 90, gospels: 30, ps: 31, torah: 60, wisdom: 90, paul: 40, prophets: 120 };
export const PLAN_NAME: Record<PlanId, StringKey> = {
  year: 'planYear', all: 'planAll', nt: 'planNT', gospels: 'planGospels', ps: 'planPs',
  torah: 'planTorah', wisdom: 'planWisdom', paul: 'planPaul', prophets: 'planProphets',
};
const ORDER = { OT: 0, DC: 1, NT: 2 } as const;
export const isPlanId = (id: string | null | undefined): id is PlanId => !!id && id in PLAN_DAYS;

/** Every chapter of a plan, in reading order (the deuterocanon after the Old Testament in the whole-Bible plan). */
export function planChapters(id: PlanId, books: Book[]): Ch[] {
  const list = books.filter(PLAN_BOOKS[id]);
  if (id === 'all') list.sort((a, b) => ORDER[a.testament] - ORDER[b.testament]);
  const out: Ch[] = [];
  for (const b of list) for (let c = 1; c <= b.chapters; c++) out.push([b.id, c]);
  return out;
}
/** The chapters of each day, spread as evenly as possible over the plan's days. */
export function planDays(id: PlanId, books: Book[]): Ch[][] {
  const ch = planChapters(id, books);
  const n = PLAN_DAYS[id];
  return Array.from({ length: n }, (_, d) => ch.slice(Math.round((d * ch.length) / n), Math.round(((d + 1) * ch.length) / n)));
}

export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** A YYYY-MM-DD date as local midnight (anything else: today). */
export function parseDay(s: string | null | undefined, now = new Date()): Date {
  const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s || '');
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(now);
  d.setHours(0, 0, 0, 0);
  return d;
}
export const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
/** Whole days from a to b (local calendar days, safe across daylight-saving changes). */
export const daysBetween = (a: Date, b: Date) => Math.round((parseDay(iso(b)).getTime() - parseDay(iso(a)).getTime()) / 864e5);
export const chKey = (b: string, c: number) => `${b}:${c}`;

/** Where a plan stands today: the day to read, how many are done, the days missed. */
export function planStatus(plan: { start: string | null; done: Record<string, true>; read: Record<string, true> }, days: Ch[][], now = new Date()) {
  const n = days.length;
  const start = parseDay(plan.start, now);
  const raw = daysBetween(start, now);
  const today = Math.max(0, Math.min(n - 1, raw));
  const doneDays = days.map((d, i) => !!plan.done[i] || (d.length > 0 && d.every(([b, c]) => plan.read[chKey(b, c)])));
  const doneCount = doneDays.filter(Boolean).length;
  const total = days.reduce((a, d) => a + d.length, 0);
  const readCh = days.reduce((a, d) => a + d.filter(([b, c]) => plan.read[chKey(b, c)]).length, 0);
  const missed = Array.from({ length: Math.max(0, Math.min(raw, n)) }, (_, i) => i).filter((i) => !doneDays[i] && i !== today);
  let firstUnread: Ch | null = null;
  for (let i = 0; i < n && !firstUnread; i++) if (!doneDays[i]) firstUnread = days[i].find(([b, c]) => !plan.read[chKey(b, c)]) || null;
  return { n, start, raw, today, doneDays, doneCount, total, readCh, missed, firstUnread, pct: n ? Math.round((100 * doneCount) / n) : 0, finished: n > 0 && doneCount === n };
}

/** "Genesis 1–3, Exodus 1" */
export function dayLabel(list: Ch[], lang: Lang, name: (id: string) => string): string {
  const groups: { b: string; from: number; to: number }[] = [];
  for (const [b, c] of list) {
    const g = groups[groups.length - 1];
    if (g && g.b === b && g.to === c - 1) g.to = c;
    else groups.push({ b, from: c, to: c });
  }
  return groups.map((g) => `${name(g.b)} ${g.from}${g.to > g.from ? '–' + g.to : ''}`).join(lang === 'ar' ? '، ' : ', ');
}

/**
 * The reading streak: how many days in a row the reader read at least one chapter, counting back from today
 * (a day not yet read today does not break it: the streak then counts from yesterday).
 */
export function streak(days: Record<string, number> | undefined, now = new Date()): number {
  if (!days) return 0;
  let d = parseDay(null, now);
  if (!days[iso(d)]) d = addDays(d, -1);
  let n = 0;
  while (days[iso(d)]) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}
