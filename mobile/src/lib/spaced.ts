// Spaced repetition for the class's flashcards (a small SM-2): a card the reader knows comes back later each time,
// one they missed comes back soon. What the reader has learnt is kept on this phone (lib/classroom.ts, the
// flashcards screen); the count of cards reviewed goes to the class as points.

export interface CardState {
  /** how easy the card is (2.5 at first; never under 1.3) */
  ease: number;
  /** days until the next review */
  interval: number;
  /** when it is next due, in ms */
  due: number;
  /** reviews in a row the reader knew it */
  reps: number;
  /** reviews in all */
  seen: number;
}
export type Grade = 'again' | 'hard' | 'good' | 'easy';
const DAY = 86_400_000;

export const fresh = (now = Date.now()): CardState => ({ ease: 2.5, interval: 0, due: now, reps: 0, seen: 0 });

/** The card's next state after the reader graded themselves. */
export function review(s: CardState, grade: Grade, now = Date.now()): CardState {
  const q = grade === 'again' ? 1 : grade === 'hard' ? 3 : grade === 'good' ? 4 : 5;
  const ease = Math.max(1.3, s.ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
  if (grade === 'again') return { ease, interval: 0, due: now + 10 * 60_000, reps: 0, seen: s.seen + 1 };
  const reps = s.reps + 1;
  let interval = reps === 1 ? 1 : reps === 2 ? 3 : Math.round(s.interval * ease);
  if (grade === 'hard') interval = Math.max(1, Math.round(interval * 0.6));
  if (grade === 'easy') interval = Math.round(interval * 1.3);
  return { ease, interval, due: now + interval * DAY, reps, seen: s.seen + 1 };
}

/** The cards to review now: the due ones first (the most overdue first), then new ones, up to `limit`. */
export function dueCards<C extends { id: string }>(cards: C[], states: Record<string, CardState>, now = Date.now(), limit = 20): C[] {
  const due = cards.filter((c) => states[c.id] && states[c.id].due <= now).sort((a, b) => states[a.id].due - states[b.id].due);
  const fresh = cards.filter((c) => !states[c.id]);
  return [...due, ...fresh].slice(0, limit);
}

/** How the deck stands: new, due now, learning (seen, due later) and known (an interval of three weeks or more). */
export function summary(cards: { id: string }[], states: Record<string, CardState>, now = Date.now()) {
  let fresh = 0;
  let due = 0;
  let learning = 0;
  let known = 0;
  for (const c of cards) {
    const s = states[c.id];
    if (!s) fresh++;
    else if (s.due <= now) due++;
    else if (s.interval >= 21) known++;
    else learning++;
  }
  return { fresh, due, learning, known, total: cards.length };
}
