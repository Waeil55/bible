// The church network in the app (Task1 §8–§23): churches, memberships, posts, photos, videos, comments, reactions,
// saved posts, reports, notifications, invitations and the pastor's and owner's tools. Reads go to Firestore with
// the reader's token; anything privileged is a backend call (firebase/functions). The server enforces every rule.
import * as ImageManipulator from 'expo-image-manipulator';

import { call, claims, count, create, getDoc, idToken, myUid, put, query, remove, stamp, update, upload, type Doc } from './cloud';
import { getState, setPrefs } from './store';

export type Role = 'pastor' | 'teacher' | 'member';
export type Visibility = 'public' | 'members' | 'teachers';
export type PostKind = 'post' | 'announcement' | 'story' | 'video';
export const REACTIONS = ['amen', 'pray', 'heart', 'like'] as const;
export type Reaction = (typeof REACTIONS)[number];

export interface Church {
  nameLower?: string;
  name: string;
  about: string;
  city: string;
  country: string;
  language: string;
  website?: string;
  contact?: string;
  logoURL?: string;
  coverURL?: string;
  joinPolicy: 'open' | 'approval';
  status: 'pending' | 'active' | 'suspended';
  pastorUid: string | null;
  pastorName: string;
  youtubeChannelId: string | null;
  youtubeRequest?: { channelId: string; by: string; at: number };
  isLive?: boolean;
  live?: { videoId: string; title: string } | null;
  upcoming?: { videoId: string; title: string; at: number | null } | null;
  memberCount?: number;
  teacherCount?: number;
  lastPostAt?: number | null;
  needsPastor?: boolean;
  createdAt?: number;
}
export interface Membership {
  churchId: string;
  uid: string;
  role: Role;
  status: 'pending' | 'active' | 'banned';
  displayName?: string;
  createdAt?: number;
}
export interface Attachment {
  name: string;
  status: 'pending' | 'ready' | 'review' | 'blocked' | 'failed';
  path?: string;
  thumb?: string;
  w?: number;
  h?: number;
}
export interface Post {
  churchId: string;
  churchName?: string;
  authorId: string;
  authorName?: string;
  authorRole?: Role;
  kind: PostKind;
  visibility: Visibility;
  text: string;
  attachments?: Attachment[];
  video?: { youtubeId: string; title?: string; isShort?: boolean } | null;
  verse?: { ref: string; text: string } | null;
  status: 'visible' | 'hidden' | 'removed';
  churchOk: boolean;
  createdAt: number;
  expiresAt?: number;
  reactionCount?: number;
  reactions?: Partial<Record<Reaction, number>>;
  commentCount?: number;
}
export interface Comment {
  authorId: string;
  authorName: string;
  authorRole?: Role;
  text: string;
  parentId: string | null;
  status: 'visible' | 'hidden' | 'removed';
  createdAt: number;
}
export interface Video {
  churchId: string;
  churchName: string;
  videoId: string;
  title: string;
  thumb: string;
  isShort: boolean;
  publishedAt: number;
  liveStatus: 'none' | 'live' | 'upcoming' | 'ended';
  scheduledStart?: number | null;
  duration?: string | null;
  available: boolean;
}
export interface Notice {
  kind: string;
  read: boolean;
  createdAt: number;
  churchId?: string;
  churchName?: string;
  postId?: string;
  name?: string;
  inviterName?: string;
  role?: string;
  count?: number;
  note?: string;
  cost?: number;
  budget?: number;
  classId?: string;
  className?: string;
  title?: string;
  challengeId?: string;
  itemId?: string;
  badge?: string;
  place?: number;
  right?: number;
  total?: number;
  /** an announcement's first words */
  text?: string;
}
/** A class: a Sunday school class, the teacher's own students, who join with a code. A meeting: open to every member. */
export type ClassKind = 'class' | 'meeting';
export interface ChurchClass {
  churchId: string;
  churchName?: string;
  teacherId: string;
  teacherName?: string;
  title: string;
  description?: string;
  schedule?: string;
  /** Missing on classes made before meetings existed: those are classes. */
  kind?: ClassKind;
  /** Written by older app versions; it no longer decides anything. */
  access?: 'open' | 'approval';
  status: 'active' | 'archived';
  churchOk: boolean;
  memberCount?: number;
  createdAt: number;
  /** what the class studies now (lib/classroom.ts Study) */
  study?: Record<string, unknown> | null;
}
export interface Enrollment {
  uid: string;
  churchId: string;
  displayName?: string;
  status: 'pending' | 'active';
  via?: 'code';
  createdAt: number;
}
export interface Lesson {
  title: string;
  body?: string;
  youtubeId?: string | null;
  authorId: string;
  authorName?: string;
  createdAt: number;
}
export interface Invitation {
  kind: 'pastor' | 'teacher';
  email: string;
  churchId: string | null;
  churchName: string | null;
  status: 'pending' | 'used' | 'revoked';
  createdAt: number;
  expiresAt: number;
}

const PAGE = 15;

// ---------- churches ----------
export async function listChurches(opts: { search?: string; liveOnly?: boolean; after?: string } = {}): Promise<Doc<Church>[]> {
  const where: [string, any, any][] = [['status', '==', 'active']];
  const term = (opts.search || '').trim().toLowerCase().normalize('NFKC').split(/\s+/)[0]?.slice(0, 12);
  if (term && term.length >= 2) where.push(['searchTokens', 'array-contains', term]);
  if (opts.liveOnly) where.push(['isLive', '==', true]);
  return query<Church>('churches', { where, orderBy: [['nameLower', 'asc']], limit: 30, after: opts.after ? [opts.after] : undefined });
}
export const getChurch = (id: string) => getDoc<Church>(`churches/${id}`);

/** The reader's own membership in a church (null for guests and non-members). */
export async function myMembership(churchId: string): Promise<Membership | null> {
  const uid = myUid();
  if (!uid) return null;
  return (await getDoc<Membership>(`memberships/${churchId}_${uid}`))?.data ?? null;
}
export async function myMemberships(): Promise<Membership[]> {
  const uid = myUid();
  if (!uid) return [];
  return (await query<Membership>('memberships', { where: [['uid', '==', uid]] })).map((d) => d.data);
}
export async function join(churchId: string, church: Church): Promise<Membership['status']> {
  const uid = myUid();
  if (!uid) throw new Error('Sign in first.');
  const status = church.joinPolicy === 'open' ? 'active' : 'pending';
  const name = getState().profile.name || getState().session?.name || '';
  await create('memberships', { churchId, uid, role: 'member', status, displayName: name.slice(0, 80) }, { id: `${churchId}_${uid}`, serverTime: ['createdAt'] });
  return status;
}
export const leave = (churchId: string) => remove(`memberships/${churchId}_${myUid()}`);
/** Remembers the reader's church (synced privately with their account; never a role). */
export const choose = (churchId: string) => setPrefs({ churchId });
export const updateChurch = (churchId: string, patch: Partial<Church>) => update(`churches/${churchId}`, patch);

// ---------- posts ----------
/** Which visibility levels a reader may list in a church's feed. */
export function levels(m: Membership | null): Visibility[] {
  if (!m || m.status !== 'active') return ['public'];
  return m.role === 'member' ? ['public', 'members'] : ['public', 'members', 'teachers'];
}
/** A church's feed, newest first, as far as the reader may see (the pastor also sees hidden posts). */
export function churchFeed(churchId: string, m: Membership | null, after?: number) {
  if (m && m.status === 'active' && m.role === 'pastor') {
    return query<Post>('posts', { where: [['churchId', '==', churchId]], orderBy: [['createdAt', 'desc']], limit: PAGE, after: after ? [after] : undefined });
  }
  return query<Post>('posts', {
    where: [['churchId', '==', churchId], ['churchOk', '==', true], ['status', '==', 'visible'], ['visibility', 'in', levels(m)]],
    orderBy: [['createdAt', 'desc']], limit: PAGE, after: after ? [after] : undefined,
  });
}
/** Public posts of every church (Discover). */
export const discoverPosts = (after?: number) =>
  query<Post>('posts', { where: [['churchOk', '==', true], ['status', '==', 'visible'], ['visibility', '==', 'public']], orderBy: [['createdAt', 'desc']], limit: PAGE, after: after ? [after] : undefined });
export const getPost = (id: string) => getDoc<Post>(`posts/${id}`);
export const isLiveStory = (p: Post) => p.kind === 'story' && (p.expiresAt || 0) > Date.now();

export interface Draft {
  churchId: string;
  churchName: string;
  role: Role;
  kind: PostKind;
  visibility: Visibility;
  text: string;
  photos: string[]; // file:// URIs from the picker
  youtube?: string;
  verse?: { ref: string; text: string } | null;
}

/** A YouTube video id from a link or an id (watch, youtu.be, shorts, live, embed). */
export function youtubeId(input: string): { id: string; isShort: boolean } | null {
  const s = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return { id: s, isShort: false };
  const m = s.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/))([A-Za-z0-9_-]{11})/);
  return m ? { id: m[1], isShort: /\/shorts\//.test(s) } : null;
}

/**
 * Publishes a post: the document first (so the photos have a post to belong to), then each photo, made smaller on
 * the phone first (at most 2048 px) to save the reader's data; the backend finishes them (thumbnails, checks).
 */
export async function publish(d: Draft, onProgress?: (done: number, total: number) => void): Promise<string> {
  const uid = myUid();
  if (!uid) throw new Error('Sign in first.');
  const names = d.photos.map((_, i) => `p${i + 1}`);
  const yt = d.youtube ? youtubeId(d.youtube) : null;
  if (d.youtube && !yt) throw new Error('This is not a YouTube link.');
  const data: Record<string, any> = {
    churchId: d.churchId, churchName: d.churchName.slice(0, 120), authorId: uid, authorName: (getState().profile.name || getState().session?.name || '').slice(0, 80),
    authorRole: d.role, kind: yt && d.kind === 'post' ? 'video' : d.kind, visibility: d.visibility, text: d.text.trim(), status: 'visible', churchOk: true,
    attachments: names.map((name) => ({ name, status: 'pending' })),
  };
  if (yt) data.video = { youtubeId: yt.id, isShort: yt.isShort };
  if (d.verse) data.verse = d.verse;
  if (d.kind === 'story') data.expiresAt = stamp(Date.now() + 24 * 3_600_000);
  const id = await create('posts', data, { serverTime: ['createdAt'] });
  for (let i = 0; i < d.photos.length; i++) {
    const small = await ImageManipulator.manipulateAsync(d.photos[i], [{ resize: { width: 2048 } }], { compress: 0.85, format: ImageManipulator.SaveFormat.JPEG });
    await upload(`uploads/${d.churchId}/${uid}/${id}/${names[i]}.jpg`, small.uri, 'image/jpeg');
    onProgress?.(i + 1, d.photos.length);
  }
  return id;
}
export const editPost = (id: string, patch: { text?: string; visibility?: Visibility }) => update(`posts/${id}`, patch);
export const deletePost = (id: string) => remove(`posts/${id}`);
export const setPostStatus = (id: string, status: 'visible' | 'hidden') => update(`posts/${id}`, { status });

// ---------- comments, reactions, saved ----------
export const comments = (postId: string, after?: number) =>
  query<Comment>('comments', { orderBy: [['createdAt', 'asc']], limit: 50, after: after ? [after] : undefined }, `posts/${postId}`);
export const addComment = (postId: string, text: string, parentId?: string | null) => call<{ id: string }>('addComment', { postId, text, parentId: parentId || null });
export const deleteComment = (postId: string, id: string) => remove(`posts/${postId}/comments/${id}`);

export async function myReaction(postId: string): Promise<Reaction | null> {
  const uid = myUid();
  if (!uid) return null;
  return ((await getDoc<{ kind: Reaction }>(`posts/${postId}/reactions/${uid}`))?.data.kind) ?? null;
}
export async function react(postId: string, kind: Reaction | null): Promise<void> {
  const uid = myUid();
  if (!uid) throw new Error('Sign in first.');
  if (kind) await put(`posts/${postId}/reactions/${uid}`, { kind }, ['createdAt']);
  else await remove(`posts/${postId}/reactions/${uid}`);
}

export async function isSaved(postId: string): Promise<boolean> {
  const uid = myUid();
  return uid ? Boolean(await getDoc(`users/${uid}/saved/${postId}`)) : false;
}
export async function save(postId: string, churchId: string, on: boolean): Promise<void> {
  const uid = myUid();
  if (!uid) throw new Error('Sign in first.');
  if (on) await create(`users/${uid}/saved`, { postId, churchId }, { id: postId, serverTime: ['savedAt'] });
  else await remove(`users/${uid}/saved/${postId}`);
}
/** Saved posts, each read again through its own rules: a post that became private shows as unavailable. */
export async function savedPosts(): Promise<{ id: string; post: Post | null }[]> {
  const uid = myUid();
  if (!uid) return [];
  const saved = await query<{ postId: string }>('saved', { orderBy: [['savedAt', 'desc']], limit: 50 }, `users/${uid}`);
  return Promise.all(saved.map(async (s) => ({ id: s.id, post: (await getPost(s.id))?.data ?? null })));
}

export type ReportCategory = 'spam' | 'abuse' | 'impersonation' | 'minor-safety' | 'illegal' | 'copyright' | 'other';
export const report = (target: string, category: ReportCategory, note = '') =>
  create('reports', { reporterId: myUid(), target, category, note: note.slice(0, 500) }, { serverTime: ['createdAt'] });

// ---------- videos ----------
export const churchVideos = (churchId: string) =>
  query<Video>('videos', { where: [['churchId', '==', churchId], ['churchOk', '==', true], ['available', '==', true]], orderBy: [['publishedAt', 'desc']], limit: 20 });
export const discoverVideos = (shorts: boolean, after?: number) =>
  query<Video>('videos', {
    where: [['churchOk', '==', true], ['available', '==', true], ...(shorts ? [['isShort', '==', true] as [string, '==', boolean]] : [])],
    orderBy: [['publishedAt', 'desc']], limit: PAGE, after: after ? [after] : undefined,
  });
export const liveChurches = () => listChurches({ liveOnly: true });

// ---------- classes ----------
const myName = () => (getState().profile.name || getState().session?.name || '').slice(0, 80);
/** A church's classes: the open ones for everyone; the pastor also sees closed ones, and a teacher their own. */
export async function churchClasses(churchId: string, m: Membership | null): Promise<Doc<ChurchClass>[]> {
  const role = m && m.status === 'active' ? m.role : null;
  if (role === 'pastor') return query<ChurchClass>('classes', { where: [['churchId', '==', churchId]], orderBy: [['createdAt', 'desc']], limit: 100 });
  const open = await query<ChurchClass>('classes', { where: [['churchId', '==', churchId], ['churchOk', '==', true], ['status', '==', 'active']], orderBy: [['createdAt', 'desc']], limit: 100 });
  if (role !== 'teacher') return open;
  const mine = await query<ChurchClass>('classes', { where: [['churchId', '==', churchId], ['teacherId', '==', myUid()]], orderBy: [['createdAt', 'desc']], limit: 50 });
  const seen = new Set(open.map((d) => d.id));
  return [...open, ...mine.filter((d) => !seen.has(d.id))];
}
export const getClass = (id: string) => getDoc<ChurchClass>(`classes/${id}`);
export const classKind = (k: Pick<ChurchClass, 'kind'>): ClassKind => (k.kind === 'meeting' ? 'meeting' : 'class');
export type CodeLength = 4 | 5 | 6;
/**
 * Opens a class or a meeting, led by the reader (the server checks they are the church's pastor or one of its
 * teachers). A class gets its join code at once; `code` is null when that step failed (the class page offers it again).
 */
export async function createClass(
  churchId: string, churchName: string, d: { title: string; description?: string; schedule?: string; kind: ClassKind }, codeLength: CodeLength = 6,
): Promise<{ id: string; code: string | null }> {
  const uid = myUid();
  if (!uid) throw new Error('Sign in first.');
  const id = await create('classes', {
    churchId, churchName: churchName.slice(0, 120), teacherId: uid, teacherName: myName(), title: d.title.trim(),
    description: (d.description || '').trim(), schedule: (d.schedule || '').trim(), kind: d.kind, status: 'active', churchOk: true,
  }, { serverTime: ['createdAt'] });
  if (d.kind !== 'class') return { id, code: null };
  const code = await newClassCode(id, codeLength).then((r) => r.code, () => null);
  return { id, code };
}
export const updateClass = (id: string, patch: Partial<Pick<ChurchClass, 'title' | 'description' | 'schedule' | 'status'>>) => update(`classes/${id}`, patch);
export const deleteClass = (id: string) => remove(`classes/${id}`);

/** A class's join code, for its own teacher and the pastor (null when it has none yet, and for anyone else: the rules refuse). */
export async function classCode(classId: string): Promise<{ code: string; length: CodeLength } | null> {
  return (await getDoc<{ code: string; length: CodeLength }>(`classes/${classId}/secret/code`))?.data ?? null;
}
/** A new join code of 4, 5 or 6 digits; the old one stops working. */
export const newClassCode = (classId: string, length: CodeLength = 6) => call<{ code: string }>('newClassCode', { classId, length });
/** Digits as typed on any keyboard: Arabic-Indic and Persian digits become 0–9, everything else is dropped. */
export const codeDigits = (s: string) =>
  s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0)).replace(/\D/g, '');
export const validCode = (s: string) => /^\d{4,6}$/.test(codeDigits(s));
/**
 * Joins the class of the church whose code this is (the server checks the code and limits wrong tries). The error's
 * `code` is NOT_FOUND for a wrong code, RESOURCE_EXHAUSTED after too many, FAILED_PRECONDITION when the reader is not
 * an active member of the church or the class is closed.
 */
export const joinClass = (churchId: string, code: string) =>
  call<{ classId: string; title: string; already: boolean }>('joinClass', { churchId, code: codeDigits(code) });
/** The classes of a church the reader is in (admitted or, in an older class, asked to join), by class id. */
export async function myClasses(churchId: string): Promise<Map<string, Enrollment['status']>> {
  const uid = myUid();
  if (!uid) return new Map();
  const rows = await query<Enrollment>('enrollments', { where: [['uid', '==', uid], ['churchId', '==', churchId]], limit: 100, group: true });
  return new Map(rows.map((r) => [r.path.split('/').slice(-3)[0], r.data.status]));
}

/** The reader's own place in a class (null when they are not in it). */
export async function myEnrollment(classId: string): Promise<Enrollment | null> {
  const uid = myUid();
  if (!uid) return null;
  return (await getDoc<Enrollment>(`classes/${classId}/enrollments/${uid}`))?.data ?? null;
}
/** Leaves a class (or, for its teacher, declines a request or removes someone). */
export const unenroll = (classId: string, uid = myUid()) => remove(`classes/${classId}/enrollments/${uid}`);
export const enrollments = (classId: string, status: Enrollment['status']) =>
  query<Enrollment>('enrollments', { where: [['status', '==', status]], orderBy: [['createdAt', 'asc']], limit: 200 }, `classes/${classId}`);
export const admit = (classId: string, uid: string) => update(`classes/${classId}/enrollments/${uid}`, { status: 'active' });

export const lessons = (classId: string) => query<Lesson>('lessons', { orderBy: [['createdAt', 'desc']], limit: 50 }, `classes/${classId}`);
export async function addLesson(classId: string, d: { title: string; body: string; youtube?: string }): Promise<string> {
  const uid = myUid();
  if (!uid) throw new Error('Sign in first.');
  const yt = d.youtube?.trim() ? youtubeId(d.youtube) : null;
  if (d.youtube?.trim() && !yt) throw new Error('This is not a YouTube link.');
  return create(`classes/${classId}/lessons`, { title: d.title.trim(), body: d.body.trim(), youtubeId: yt?.id ?? null, authorId: uid, authorName: myName() }, { serverTime: ['createdAt'] });
}
export const deleteLesson = (classId: string, id: string) => remove(`classes/${classId}/lessons/${id}`);

// ---------- notifications ----------
export async function notifications(): Promise<Doc<Notice>[]> {
  const uid = myUid();
  if (!uid) return [];
  return query<Notice>('notifications', { orderBy: [['createdAt', 'desc']], limit: 40 }, `users/${uid}`);
}
export async function unreadCount(): Promise<number> {
  const uid = myUid();
  if (!uid) return 0;
  return count('notifications', [['read', '==', false]], `users/${uid}`);
}
export const markRead = (id: string) => update(`users/${myUid()}/notifications/${id}`, { read: true });

// ---------- invitations ----------
export const createInvitation = (kind: 'pastor' | 'teacher', email: string, churchId?: string) =>
  call<{ id: string; link: string; expiresAt: number }>('createInvitation', { kind, email, churchId });
export const revokeInvitation = (id: string) => call('revokeInvitation', { id });
export const previewInvitation = (id: string, token: string) =>
  call<{ kind: 'pastor' | 'teacher'; inviterName: string; churchName: string | null; state: 'valid' | 'used' | 'revoked' | 'expired'; emailHint: string; forYou: boolean; emailVerified: boolean; newChurch?: boolean }>('previewInvitation', { id, token });
export const redeemInvitation = (id: string, token: string, church?: { name: string; city: string; country: string; language: string; about: string }) =>
  call<{ churchId: string; churchStatus: 'active' | 'pending'; role: Role }>('redeemInvitation', { id, token, church });
export async function myInvitations(): Promise<Doc<Invitation>[]> {
  const uid = myUid();
  if (!uid) return [];
  return query<Invitation>('invitations', { where: [['invitedBy', '==', uid]], orderBy: [['createdAt', 'desc']], limit: 30 });
}
/** The id and token in an invitation link (…/invite.html#i=…&t=… or askholybible://invite?i=…&t=…). */
export function parseInviteLink(link: string): { id: string; token: string } | null {
  const m = link.match(/[#?&]i=([A-Za-z0-9]{10,40})&t=([A-Za-z0-9_-]{20,100})/);
  return m ? { id: m[1], token: m[2] } : null;
}
export const requestChurch = (d: { name: string; city: string; country: string; language: string; about: string; contact: string }) => call<{ id: string }>('requestChurch', d);

// ---------- church membership tools ----------
export const members = (churchId: string, status?: Membership['status']) =>
  query<Membership>('memberships', { where: [['churchId', '==', churchId], ...(status ? [['status', '==', status] as [string, '==', string]] : [])], orderBy: [['createdAt', 'desc']], limit: 100 });
export const setMember = (churchId: string, uid: string, action: 'approve' | 'ban' | 'unban' | 'remove' | 'makeTeacher' | 'makeMember') => call('setMember', { churchId, uid, action });
export const proposeChannel = (churchId: string, channel: string) => call<{ channelId: string }>('proposeChannel', { churchId, channel });
export const refreshVideos = (churchId: string) => call('refreshVideos', { churchId });
export const moderate = (target: string, action: 'hide' | 'restore' | 'remove', reason = '') => call('moderate', { target, action, reason });
export const resolveReport = (id: string) => call('resolveReport', { id });
export interface Report { reporterId: string; target: string; category: ReportCategory; note?: string; churchId?: string; status: 'open' | 'resolved'; createdAt: number }
export const churchReports = (churchId: string) =>
  query<Report>('reports', { where: [['churchId', '==', churchId], ['status', '==', 'open']], orderBy: [['createdAt', 'desc']], limit: 50 });

// ---------- the owner's tools ----------
export const isOwner = () => claims().owner === true;
export const claimOwner = async () => {
  await call('claimOwner');
  await idToken(true, true); // a fresh sign-in token carries the new role
};
export interface Overview {
  churches: { active: number; pending: number; suspended: number };
  users: number; pastors: number; teachers: number; pendingRequests: number; openReports: number;
  invitationsThisWeek: number; postsThisWeek: number; accountsSuspended: number;
  config: Record<string, number | boolean>;
  youtube: { unitsToday: number; apiKey: boolean; quotaExceededAt?: unknown };
  owners: { uid: string; email: string; name: string }[];
  billing: { cost: number; budget: number; currency: string; at: number | null } | null;
  announcement: { en: string; ar: string; until: number | null } | null;
}
export const ownerOverview = () => call<Overview>('ownerOverview');
export const churchesByStatus = (status: Church['status']) => query<Church>('churches', { where: [['status', '==', status]], orderBy: [['createdAt', 'desc']], limit: 50 });
export const setChurchStatus = (churchId: string, status: 'active' | 'suspended', reason = '') => call('setChurchStatus', { churchId, status, reason });
export type ChurchAdminPatch = Partial<Pick<Church, 'name' | 'about' | 'city' | 'country' | 'language' | 'website' | 'contact' | 'joinPolicy'>> & { youtubeChannelId?: string | null };
export const updateChurchAdmin = (churchId: string, patch: ChurchAdminPatch) => call('updateChurchAdmin', { churchId, ...patch });
/** Churches in one state, by name, for the owner (a suspended or waiting church is in no public list). */
export function allChurches(status: Church['status'], opts: { search?: string; after?: string } = {}): Promise<Doc<Church>[]> {
  const where: [string, any, any][] = [['status', '==', status]];
  const term = (opts.search || '').trim().toLowerCase().normalize('NFKC').split(/\s+/)[0]?.slice(0, 12);
  if (term && term.length >= 2) where.push(['searchTokens', 'array-contains', term]);
  return query<Church>('churches', { where, orderBy: [['nameLower', 'asc']], limit: 30, after: opts.after ? [opts.after] : undefined });
}
export const transferPastor = (churchId: string, toUid: string) => call('transferPastor', { churchId, toUid });
export interface ChurchRequest { name: string; city: string; country: string; language: string; about: string; contact: string; email: string; name_of_requester: string; status: string; createdAt: number }
export const churchRequests = () => query<ChurchRequest>('churchRequests', { where: [['status', '==', 'pending']], orderBy: [['createdAt', 'asc']], limit: 50 });
export const reviewChurchRequest = (id: string, approve: boolean, note = '') => call<{ churchId: string | null }>('reviewChurchRequest', { id, approve, note });
export const openReports = () => query<Report>('reports', { where: [['status', '==', 'open']], orderBy: [['createdAt', 'desc']], limit: 50 });
export const setPlatformConfig = (patch: Record<string, number | boolean>) => call('setPlatformConfig', patch);
export type GlobalAIProvider = 'builtin' | 'gemini' | 'openai' | 'anthropic';
export interface GlobalAIStatus { provider: GlobalAIProvider; configured: boolean }
export const getGlobalAIConfig = () => call<GlobalAIStatus>('getGlobalAIConfig');
export const setGlobalAIConfig = (provider: GlobalAIProvider, apiKey: string) =>
  call<GlobalAIStatus>('setGlobalAIConfig', { provider, apiKey });
export type ServiceName = 'youtube' | 'horde';
export interface ServiceKeyStatus { configured: boolean; source: 'console' | 'server' | 'none'; hint: string }
export type ServiceKeys = Record<ServiceName, ServiceKeyStatus>;
export const getServiceKeys = () => call<ServiceKeys>('getServiceKeys');
/** Checks the key with the service, then saves it; an empty key removes the owner's one. */
export const setServiceKey = (name: ServiceName, key: string) => call<ServiceKeys>('setServiceKey', { name, key });
export interface AuditLine { event: string; by: string; at: number; uid?: string | null; churchId?: string | null; reason?: string | null }
/** The security log, newest first; `after` is the time of the last line already shown. */
export const auditLog = (after?: number, limit = 40) => query<AuditLine>('auditEvents', { orderBy: [['at', 'desc']], limit, after: after ? [stamp(after)] : undefined });
/** Every invitation on the platform, newest first (a pastor sees only their own). */
export const allInvitations = () => query<Invitation & { inviterName?: string }>('invitations', { orderBy: [['createdAt', 'desc']], limit: 30 });
export const churchInvitations = (churchId: string) => query<Invitation>('invitations', { where: [['churchId', '==', churchId]], limit: 30 });

export interface PersonRow { uid: string; email: string; name: string; verified: boolean; suspended: boolean; owner: boolean; createdAt: number | null; lastSignIn: number | null }
export interface PersonDetail extends PersonRow {
  suspendedReason: string;
  churches: { churchId: string; name: string; role: Role; status: Membership['status'] }[];
  posts: number; comments: number; reportsFiled: number;
  activity: (AuditLine & { id: string })[];
}
export type AccountAction = 'suspend' | 'restore' | 'signOut' | 'confirmEmail' | 'hideContent' | 'showContent' | 'removeOwner' | 'delete';
export const ownerPeople = (q = '') => call<{ people: PersonRow[]; matches?: number; scanned: number; more: boolean }>('ownerPeople', { q });
export const ownerPerson = (uid: string) => call<PersonDetail>('ownerPerson', { uid });
export const ownerAccount = (uid: string, action: AccountAction, extra: { reason?: string; confirm?: string } = {}) => call<{ ok: boolean; count?: number }>('ownerAccount', { uid, action, ...extra });
export const ownerRecount = () => call<{ churches: number; fixed: number }>('ownerRecount');
export const setAnnouncement = (d: { en?: string; ar?: string; days?: number; clear?: boolean }) => call('setAnnouncement', d);
export const platformConfig = async () => (await getDoc<Record<string, number | boolean>>('config/platform'))?.data ?? {};

/** The owner's message to everyone, while it lasts (readable without an account). */
export async function currentAnnouncement(): Promise<{ id: string; en: string; ar: string } | null> {
  const a = (await getDoc<{ en?: string; ar?: string; at?: number; until?: number }>('config/announcement'))?.data;
  if (!a || (a.until && a.until < Date.now())) return null;
  return { id: String(a.at || a.until || ''), en: a.en || '', ar: a.ar || '' };
}
