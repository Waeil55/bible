// The classroom inside a class or meeting (firebase/functions/src/classroom.js, firestore.rules): what the class
// studies, live challenges and exams, flashcards, raised hands, the chat, the feed with its reactions and comments,
// and each student's progress. Reads go to Firestore with the reader's token; scores, grades, counts and badges are
// the backend's.
import { call, create, getDoc, myUid, put, query, remove, stamp, update, type Doc } from './cloud';
import { getState } from './store';
import type { Lang } from './types';

// ---------- what the class studies ----------
export type StudyKind = 'bible' | 'agpeya' | 'saint' | 'book';
export interface Study {
  kind: StudyKind;
  /** a Bible passage: book id, chapter and the verses from–to (none = the whole chapter) */
  book?: string;
  chapter?: number;
  from?: number;
  to?: number;
  /** an Agpeya hour (prime, terce, …) */
  hour?: string;
  /** a day of the Synaxarium (Coptic month and day) */
  m?: number;
  d?: number;
  /** a chapter of a church book from the Library */
  bookId?: string;
  n?: number;
  lang?: Lang;
  /** as the teacher saw it ("يوحنا 3: 1–21") */
  title: string;
  /** a word from the teacher to the class about it */
  note?: string;
  setAt: number;
  by: string;
}
const myName = () => (getState().profile.name || getState().session?.name || '').slice(0, 80);
export const setStudy = (classId: string, s: Omit<Study, 'setAt' | 'by'>) =>
  update(`classes/${classId}`, { study: { ...s, title: s.title.slice(0, 200), note: (s.note || '').slice(0, 1000), setAt: Date.now(), by: myUid() } });
export const clearStudy = (classId: string) => update(`classes/${classId}`, { study: null });

// ---------- challenges (a live quiz) and exams ----------
export interface Question {
  q: string;
  options: string[];
  /** the verse the answer comes from, when the question is about a passage */
  verse?: number;
  /** a line shown after the answer (the verse, or why) */
  why?: string;
}
export type ChallengeMode = 'live' | 'exam';
export interface Winner { uid: string; name: string; score: number; right: number }
export interface Challenge {
  title: string;
  mode: ChallengeMode;
  status: 'draft' | 'live' | 'ended';
  questions: Question[];
  /** the question open now (-1: none, the lobby) */
  current: number;
  questionAt?: number;
  /** a live challenge: seconds per question */
  seconds?: number;
  /** an exam: minutes to finish */
  minutes?: number;
  openUntil?: number | null;
  showAnswers?: boolean;
  /** the right answers of the questions closed so far (the whole key once ended) */
  reveal?: number[];
  source?: string;
  createdBy: string;
  createdByName?: string;
  createdAt: number;
  endedAt?: number;
  winners?: Winner[];
  participants?: number;
  prize?: string;
  message?: string;
}
export interface AnswerSheet {
  uid: string;
  name: string;
  answers: Record<string, { choice: number; right: boolean; points: number; ms?: number }>;
  score: number;
  right: number;
  count?: number;
  total?: number;
  submittedAt?: number;
  durationMs?: number | null;
}
export const challenges = (classId: string) => query<Challenge>('challenges', { orderBy: [['createdAt', 'desc']], limit: 50 }, `classes/${classId}`);
export const getChallenge = (classId: string, id: string) => getDoc<Challenge>(`classes/${classId}/challenges/${id}`);
/** Writes a challenge or an exam: the questions without their answers, and the key where only the leaders read it. */
export async function createChallenge(classId: string, d: { title: string; mode: ChallengeMode; questions: Question[]; answers: number[]; seconds?: number; minutes?: number; source?: string }): Promise<string> {
  const uid = myUid();
  if (!uid) throw new Error('Sign in first.');
  const id = await create(`classes/${classId}/challenges`, {
    title: d.title.trim().slice(0, 200), mode: d.mode, status: 'draft', questions: d.questions.map(cleanQuestion), current: -1, reveal: [],
    ...(d.mode === 'live' ? { seconds: clamp(d.seconds ?? 20, 5, 300) } : { minutes: clamp(d.minutes ?? 15, 1, 180), showAnswers: true }),
    ...(d.source ? { source: d.source.slice(0, 300) } : {}), createdBy: uid, createdByName: myName(),
  }, { serverTime: ['createdAt'] });
  await put(`classes/${classId}/challenges/${id}/secret/key`, { answers: d.answers });
  return id;
}
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(n)));
// (a Firestore timestamp from a time in ms; cloud.ts turns a Stamp into one)
const stampMs = (ms: number) => stamp(ms);
const cleanQuestion = (x: Question): Question => ({ q: x.q.trim().slice(0, 500), options: x.options.map((o) => o.trim().slice(0, 200)), ...(x.verse ? { verse: x.verse } : {}), ...(x.why ? { why: x.why.slice(0, 600) } : {}) });
export async function updateChallenge(classId: string, id: string, d: { title?: string; questions?: Question[]; answers?: number[]; seconds?: number; minutes?: number }): Promise<void> {
  const patch: Record<string, unknown> = {};
  if (d.title != null) patch.title = d.title.trim().slice(0, 200);
  if (d.questions) patch.questions = d.questions.map(cleanQuestion);
  if (d.seconds != null) patch.seconds = clamp(d.seconds, 5, 300);
  if (d.minutes != null) patch.minutes = clamp(d.minutes, 1, 180);
  if (Object.keys(patch).length) await update(`classes/${classId}/challenges/${id}`, patch);
  if (d.answers) await put(`classes/${classId}/challenges/${id}/secret/key`, { answers: d.answers });
}
/** The answer key (the leaders only; null for everyone else). */
export const challengeKey = async (classId: string, id: string) => (await getDoc<{ answers: number[] }>(`classes/${classId}/challenges/${id}/secret/key`))?.data.answers ?? null;
export const deleteChallenge = (classId: string, id: string) => remove(`classes/${classId}/challenges/${id}`);
/** The teacher opens the lobby (live) or the exam. */
export const startChallenge = (classId: string, id: string, mode: ChallengeMode, minutes?: number) =>
  update(`classes/${classId}/challenges/${id}`, mode === 'exam'
    ? { status: 'live', current: -1, openUntil: minutes ? stampMs(Date.now() + (minutes + 5) * 60_000) : null }
    : { status: 'live', current: -1 });
/** The teacher shows question i: its time starts now on the server's clock. */
export const openQuestion = (classId: string, id: string, i: number) => update(`classes/${classId}/challenges/${id}`, { current: i, questionAt: stampMs(Date.now()) });
/** The teacher closes question i and shows its answer (reveal holds the key up to it); the question stays shown. */
export const revealAnswers = (classId: string, id: string, reveal: number[]) => update(`classes/${classId}/challenges/${id}`, { reveal, current: -2 - (reveal.length - 1) });
export const endChallenge = (classId: string, challengeId: string, prize = '', message = '') =>
  call<{ winners: Winner[]; participants: number }>('endChallenge', { classId, challengeId, prize, message });
export const answerChallenge = (classId: string, challengeId: string, q: number, choice: number) =>
  call<{ right: boolean; points: number; score: number; again: boolean }>('answerChallenge', { classId, challengeId, q, choice });
export const submitExam = (classId: string, challengeId: string, answers: number[], startedAt: number) =>
  call<{ right: number; total: number; score: number; key: number[] | null }>('submitExam', { classId, challengeId, answers, startedAt });
export const answerSheets = (classId: string, id: string) => query<AnswerSheet>('answers', { orderBy: [['score', 'desc']], limit: 200 }, `classes/${classId}/challenges/${id}`);
export async function myAnswers(classId: string, id: string): Promise<AnswerSheet | null> {
  const uid = myUid();
  return uid ? ((await getDoc<AnswerSheet>(`classes/${classId}/challenges/${id}/answers/${uid}`))?.data ?? null) : null;
}
/** The question shown now: current ≥ 0 while one is open; -2-i while question i is closed and its answer shown. */
export const shownQuestion = (ch: Challenge): { i: number; open: boolean } | null => {
  if (ch.current >= 0) return { i: ch.current, open: true };
  if (ch.current <= -2) return { i: -2 - ch.current, open: false };
  return null;
};


// ---------- flashcards ----------
export type CardKind = 'verse' | 'qa' | 'saint';
export interface Card { kind: CardKind; front: string; back: string; ref?: string; createdBy: string; createdAt: number }
export const cards = (classId: string) => query<Card>('cards', { orderBy: [['createdAt', 'asc']], limit: 500 }, `classes/${classId}`);
export const addCard = (classId: string, d: { kind: CardKind; front: string; back: string; ref?: string }) =>
  create(`classes/${classId}/cards`, { kind: d.kind, front: d.front.trim().slice(0, 1500), back: d.back.trim().slice(0, 3000), ...(d.ref ? { ref: d.ref.slice(0, 60) } : {}), createdBy: myUid() }, { serverTime: ['createdAt'] });
export async function addCards(classId: string, list: { kind: CardKind; front: string; back: string; ref?: string }[]): Promise<number> {
  let n = 0;
  for (const d of list) {
    await addCard(classId, d);
    n++;
  }
  return n;
}
export const deleteCard = (classId: string, id: string) => remove(`classes/${classId}/cards/${id}`);

// ---------- progress, badges, leaderboard ----------
export interface Progress {
  uid: string;
  name: string;
  points: number;
  streak: number;
  lastDay?: string;
  badges: string[];
  counts: Partial<Record<'answers' | 'right' | 'perfect' | 'podiums' | 'wins' | 'exams' | 'passed' | 'scholar' | 'cards' | 'hands' | 'chats' | 'reactions' | 'comments' | 'studies', number>>;
  updatedAt?: number;
}
export const BADGES = ['first_answer', 'sharp', 'perfect', 'podium', 'winner', 'streak3', 'streak7', 'streak30', 'cards50', 'cards200', 'passed', 'scholar', 'curious', 'voice', 'friendly', 'commenter', 'reader', 'points500', 'points2000', 'points10000'] as const;
export type Badge = (typeof BADGES)[number];
export const leaderboard = (classId: string) => query<Progress>('progress', { orderBy: [['points', 'desc']], limit: 100 }, `classes/${classId}`);
export async function myProgress(classId: string): Promise<Progress | null> {
  const uid = myUid();
  return uid ? ((await getDoc<Progress>(`classes/${classId}/progress/${uid}`))?.data ?? null) : null;
}
/** Tells the backend about work done on the phone: flashcards reviewed, the study opened (points and the streak). */
export const classActivity = (classId: string, kind: 'cards' | 'study', n = 1) => call<{ points: number; badges: string[] }>('classActivity', { classId, kind, n });

// ---------- raised hands ----------
export type HandKind = 'question' | 'chat';
export interface Hand { uid: string; name?: string; kind: HandKind; text?: string; status: 'raised' | 'answering' | 'done'; raisedAt: number; answer?: string; answeredAt?: number }
export const hands = (classId: string) => query<Hand>('hands', { where: [['status', 'in', ['raised', 'answering']]], orderBy: [['raisedAt', 'asc']], limit: 100 }, `classes/${classId}`);
export const allHands = (classId: string) => query<Hand>('hands', { orderBy: [['raisedAt', 'asc']], limit: 100 }, `classes/${classId}`);
export async function myHand(classId: string): Promise<Hand | null> {
  const uid = myUid();
  return uid ? ((await getDoc<Hand>(`classes/${classId}/hands/${uid}`))?.data ?? null) : null;
}
export async function raiseHand(classId: string, kind: HandKind, text = ''): Promise<void> {
  const uid = myUid();
  if (!uid) throw new Error('Sign in first.');
  await put(`classes/${classId}/hands/${uid}`, { uid, name: myName(), kind, text: text.trim().slice(0, 500), status: 'raised' }, ['raisedAt']);
}
export const lowerHand = (classId: string, uid = myUid()) => remove(`classes/${classId}/hands/${uid}`);
/** The teacher takes a hand: being answered now, or done (with the answer written, when it is). */
export const setHand = (classId: string, uid: string, status: Hand['status'], answer?: string) =>
  update(`classes/${classId}/hands/${uid}`, { status, ...(answer != null ? { answer: answer.trim().slice(0, 1000), answeredAt: stampMs(Date.now()) } : {}) });

// ---------- the chat ----------
export interface ChatMessage { uid: string; name: string; role: 'student' | 'teacher' | 'pastor'; text: string; replyTo?: string | null; createdAt: number }
export const chat = async (classId: string, limit = 80) => (await query<ChatMessage>('chat', { orderBy: [['createdAt', 'desc']], limit }, `classes/${classId}`)).reverse();
export const sendMessage = (classId: string, text: string, replyTo?: string) => call<{ id: string }>('sendClassMessage', { classId, text, replyTo: replyTo || null });
export const deleteMessage = (classId: string, id: string) => remove(`classes/${classId}/chat/${id}`);

// ---------- the feed ----------
export const FEED_REACTIONS = ['like', 'love', 'amen', 'pray'] as const;
export type FeedReaction = (typeof FEED_REACTIONS)[number];
export type FeedKind = 'post' | 'lesson' | 'study' | 'challenge' | 'exam' | 'badge';
export interface FeedItem {
  kind: FeedKind;
  refId?: string;
  title?: string;
  text?: string;
  by: string;
  byName?: string;
  createdAt: number;
  reactionCount?: number;
  commentCount?: number;
  reactions?: Partial<Record<FeedReaction, number>>;
  /** a challenge's results, or the study chosen */
  data?: { winners?: Winner[]; participants?: number; questions?: number; prize?: string } & Partial<Study>;
}
export interface FeedComment { uid: string; name: string; text: string; createdAt: number }
export const feed = (classId: string, after?: number) => query<FeedItem>('feed', { orderBy: [['createdAt', 'desc']], limit: 20, after: after ? [after] : undefined }, `classes/${classId}`);
export const getFeedItem = (classId: string, id: string) => getDoc<FeedItem>(`classes/${classId}/feed/${id}`);
export const postToFeed = (classId: string, text: string, title = '') =>
  create(`classes/${classId}/feed`, { kind: 'post', title: title.trim().slice(0, 200), text: text.trim().slice(0, 3000), by: myUid(), byName: myName(), reactionCount: 0, commentCount: 0, reactions: {} }, { serverTime: ['createdAt'] });
export const deleteFeedItem = (classId: string, id: string) => remove(`classes/${classId}/feed/${id}`);
export async function myFeedReaction(classId: string, itemId: string): Promise<FeedReaction | null> {
  const uid = myUid();
  return uid ? ((await getDoc<{ kind: FeedReaction }>(`classes/${classId}/feed/${itemId}/reactions/${uid}`))?.data.kind ?? null) : null;
}
export async function reactToFeed(classId: string, itemId: string, kind: FeedReaction | null): Promise<void> {
  const uid = myUid();
  if (!uid) throw new Error('Sign in first.');
  if (kind) await put(`classes/${classId}/feed/${itemId}/reactions/${uid}`, { kind, name: myName() }, ['createdAt']);
  else await remove(`classes/${classId}/feed/${itemId}/reactions/${uid}`);
}
export const feedComments = (classId: string, itemId: string) => query<FeedComment>('comments', { orderBy: [['createdAt', 'asc']], limit: 100 }, `classes/${classId}/feed/${itemId}`);
export const addFeedComment = (classId: string, itemId: string, text: string) =>
  create(`classes/${classId}/feed/${itemId}/comments`, { uid: myUid(), name: myName(), text: text.trim().slice(0, 1000) }, { serverTime: ['createdAt'] });
export const deleteFeedComment = (classId: string, itemId: string, id: string) => remove(`classes/${classId}/feed/${itemId}/comments/${id}`);

/** Everything a class page needs at once (one round of requests, in parallel). */
export async function classroomSummary(classId: string, canRead: boolean, lead: boolean) {
  if (!canRead) return { live: [] as Doc<Challenge>[], hands: [] as Doc<Hand>[], progress: null as Progress | null, feed: [] as Doc<FeedItem>[] };
  const [chs, hs, p, f] = await Promise.all([
    challenges(classId).catch(() => [] as Doc<Challenge>[]),
    hands(classId).catch(() => [] as Doc<Hand>[]),
    lead ? Promise.resolve(null) : myProgress(classId).catch(() => null),
    feed(classId).catch(() => [] as Doc<FeedItem>[]),
  ]);
  return { live: chs.filter((x) => x.data.status === 'live'), recent: chs.slice(0, 3), hands: hs, progress: p, feed: f.slice(0, 3) };
}
