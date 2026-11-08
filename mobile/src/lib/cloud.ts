// Firestore, Cloud Functions and Storage over plain HTTPS with the signed-in reader's Firebase ID token (no native
// modules, so it works in Expo Go). Nothing here is trusted: every read and write is checked again by the server
// (firebase/firestore.rules, firebase/storage.rules, firebase/functions).
import * as auth from './auth';
import { CONFIG, cloudConfigured } from './config';
import { getState, setState } from './store';

export class CloudError extends Error {
  constructor(message: string, public code = '') {
    super(message);
  }
}

const project = () => CONFIG.firebase.projectId;
const BASE = () => `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(project())}/databases/(default)/documents`;
const FUNCTIONS = () => `https://us-central1-${project()}.cloudfunctions.net`;
const bucket = () => CONFIG.firebase.storageBucket || `${project()}.firebasestorage.app`;

// ---------- the sign-in token ----------
/** The current ID token, refreshed when needed; null for a guest (or throws when `required`). */
export async function idToken(required = false, force = false): Promise<string | null> {
  const s = getState().session;
  if (!s) {
    if (required) throw new CloudError('Sign in first.', 'unauthenticated');
    return null;
  }
  const f = await auth.fresh(force ? { ...s, expiresAt: 0 } : s);
  if (!f) {
    setState({ session: null });
    if (required) throw new CloudError('Sign in again.', 'unauthenticated');
    return null;
  }
  if (f !== s) setState({ session: f });
  return f.accessToken;
}

/** The token's claims (for showing the right screens only; the server decides). */
export function claims(): { owner?: boolean; email_verified?: boolean; email?: string } {
  const s = getState().session;
  if (!s) return {};
  try {
    const part = s.accessToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(decodeURIComponent(escape(atob(part + '==='.slice((part.length + 3) % 4)))));
  } catch {
    return {};
  }
}
export const myUid = () => getState().session?.userId || null;

// ---------- Firestore values ----------
/** A point in time to store as a Firestore timestamp (plain numbers are stored as numbers). */
export class Stamp {
  constructor(public ms: number) {}
}
export const stamp = (ms: number) => new Stamp(ms);

type FsValue = Record<string, any>;
function fromValue(v: FsValue): any {
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('timestampValue' in v) return Date.parse(v.timestampValue);
  if ('stringValue' in v) return v.stringValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromValue);
  if ('mapValue' in v) return fromFields(v.mapValue.fields || {});
  return v.referenceValue ?? v.geoPointValue ?? v.bytesValue ?? null;
}
function fromFields(fields: Record<string, FsValue>): any {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(fields)) out[k] = fromValue(v);
  return out;
}
function toValue(v: any): FsValue {
  if (v === null || v === undefined) return { nullValue: null };
  if (v instanceof Stamp) return { timestampValue: new Date(v.ms).toISOString() };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toValue) } };
  return { mapValue: { fields: toFields(v) } };
}
function toFields(o: Record<string, any>): Record<string, FsValue> {
  const out: Record<string, FsValue> = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined) out[k] = toValue(v);
  return out;
}

export interface Doc<T> {
  id: string;
  path: string;
  data: T;
}
function toDoc<T>(d: { name: string; fields?: Record<string, FsValue> }): Doc<T> {
  const path = d.name.split('/documents/')[1];
  return { id: path.split('/').pop() as string, path, data: fromFields(d.fields || {}) as T };
}

// ---------- requests ----------
const MESSAGES: Record<string, string> = {
  PERMISSION_DENIED: 'You do not have access to this.',
  NOT_FOUND: 'This is no longer available.',
  UNAUTHENTICATED: 'Sign in first.',
  RESOURCE_EXHAUSTED: 'Too many requests. Try again later.',
  UNAVAILABLE: 'The service is busy. Try again in a moment.',
};

async function request<T>(url: string, init: RequestInit, opts: { auth?: boolean; allow?: number[] } = {}): Promise<T | null> {
  if (!cloudConfigured()) throw new CloudError('Church features are not set up yet.', 'not-configured');
  const token = await idToken(opts.auth === true);
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...((init.headers as Record<string, string>) || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  let r: Response;
  try {
    r = await fetch(url, { ...init, headers });
  } catch {
    throw new CloudError('No connection. Try again when you are online.', 'offline');
  }
  if (opts.allow && opts.allow.includes(r.status)) return null;
  const text = await r.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!r.ok) {
    const e = Array.isArray(body) ? body[0]?.error : body?.error;
    const status = String(e?.status || r.status);
    throw new CloudError(MESSAGES[status] || e?.message || `Error ${r.status}`, status);
  }
  return body as T;
}

// Documents every screen of a class reads again (the class itself, the reader's membership in its church, their
// enrollment, the church): kept for a short while, so moving between the classroom's screens costs no new reads.
// Any write from this app forgets them all, so what the reader changes shows at once; what others change shows
// within REMEMBER_MS or on the screen's own refresh.
const REMEMBER_MS = 20_000;
const REMEMBERED = /^(classes\/[^/]+|memberships\/[^/]+|churches\/[^/]+|classes\/[^/]+\/enrollments\/[^/]+|classes\/[^/]+\/secret\/code|config\/announcement)$/;
const remembered = new Map<string, { at: number; uid: string | null; p: Promise<Doc<any> | null> }>();
export const forgetDocs = () => remembered.clear();

/** One document, or null when it does not exist or the reader may not see it. `fresh`: never the remembered copy. */
export function getDoc<T>(path: string, opts: { fresh?: boolean } = {}): Promise<Doc<T> | null> {
  const uid = myUid();
  const hit = remembered.get(path);
  if (!opts.fresh && hit && hit.uid === uid && Date.now() - hit.at < REMEMBER_MS) return hit.p as Promise<Doc<T> | null>;
  const p = request<any>(`${BASE()}/${path}`, { method: 'GET' }, { allow: [403, 404] }).then((d) => (d ? toDoc<T>(d) : null));
  if (REMEMBERED.test(path)) {
    remembered.set(path, { at: Date.now(), uid, p });
    p.catch(() => remembered.delete(path));
    if (remembered.size > 200) remembered.delete(remembered.keys().next().value as string);
  }
  return p;
}

type Op = '==' | '!=' | '<' | '<=' | '>' | '>=' | 'in' | 'array-contains';
const OPS: Record<Op, string> = {
  '==': 'EQUAL', '!=': 'NOT_EQUAL', '<': 'LESS_THAN', '<=': 'LESS_THAN_OR_EQUAL', '>': 'GREATER_THAN',
  '>=': 'GREATER_THAN_OR_EQUAL', in: 'IN', 'array-contains': 'ARRAY_CONTAINS',
};
export interface Query {
  where?: [string, Op, any][];
  orderBy?: [string, 'asc' | 'desc'][];
  limit?: number;
  /** Values of the orderBy fields of the last item already shown (the next page starts after it). */
  after?: any[];
  /** Every collection of this name, wherever it is (a collection-group query; the rules must allow it). */
  group?: boolean;
}

/** A query on a collection (`parent` for a subcollection, e.g. posts/abc for its comments). */
export async function query<T>(collection: string, q: Query = {}, parent = ''): Promise<Doc<T>[]> {
  const filters = (q.where || []).map(([field, op, value]) => ({ fieldFilter: { field: { fieldPath: field }, op: OPS[op], value: toValue(op === 'in' ? value : value) } }));
  const structuredQuery: Record<string, any> = { from: [{ collectionId: collection, ...(q.group ? { allDescendants: true } : {}) }] };
  if (filters.length === 1) structuredQuery.where = filters[0];
  if (filters.length > 1) structuredQuery.where = { compositeFilter: { op: 'AND', filters } };
  if (q.orderBy) structuredQuery.orderBy = q.orderBy.map(([f, dir]) => ({ field: { fieldPath: f }, direction: dir === 'desc' ? 'DESCENDING' : 'ASCENDING' }));
  if (q.limit) structuredQuery.limit = q.limit;
  if (q.after) structuredQuery.startAt = { values: q.after.map((v) => toValue(typeof v === 'number' && q.orderBy && /At$/.test(q.orderBy[0][0]) ? new Stamp(v) : v)), before: false };
  const rows = await request<any[]>(`${BASE()}${parent ? `/${parent}` : ''}:runQuery`, { method: 'POST', body: JSON.stringify({ structuredQuery }) });
  return (rows || []).filter((r) => r.document).map((r) => toDoc<T>(r.document));
}

const newId = () => Array.from({ length: 20 }, () => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 62)]).join('');

/** Creates a document (it must not exist yet); `serverTime` fields are set to the server's clock. Returns its id. */
export async function create(collectionPath: string, data: Record<string, any>, opts: { id?: string; serverTime?: string[] } = {}): Promise<string> {
  const id = opts.id || newId();
  const name = `projects/${project()}/databases/(default)/documents/${collectionPath}/${id}`;
  const write: Record<string, any> = { update: { name, fields: toFields(data) }, currentDocument: { exists: false } };
  if (opts.serverTime?.length) write.updateTransforms = opts.serverTime.map((f) => ({ fieldPath: f, setToServerValue: 'REQUEST_TIME' }));
  forgetDocs();
  await request(`${BASE().replace(/\/documents$/, '')}/documents:commit`, { method: 'POST', body: JSON.stringify({ writes: [write] }) }, { auth: true });
  return id;
}

/** Writes a whole document (created or replaced). */
export async function put(path: string, data: Record<string, any>, serverTime: string[] = []): Promise<void> {
  const name = `projects/${project()}/databases/(default)/documents/${path}`;
  const write: Record<string, any> = { update: { name, fields: toFields(data) } };
  if (serverTime.length) write.updateTransforms = serverTime.map((f) => ({ fieldPath: f, setToServerValue: 'REQUEST_TIME' }));
  forgetDocs();
  await request(`${BASE().replace(/\/documents$/, '')}/documents:commit`, { method: 'POST', body: JSON.stringify({ writes: [write] }) }, { auth: true });
}

/** Changes only the given fields of an existing document. */
export async function update(path: string, data: Record<string, any>): Promise<void> {
  const mask = Object.keys(data).map((f) => `updateMask.fieldPaths=${encodeURIComponent(f)}`).join('&');
  forgetDocs();
  await request(`${BASE()}/${path}?${mask}&currentDocument.exists=true`, { method: 'PATCH', body: JSON.stringify({ fields: toFields(data) }) }, { auth: true });
}

export async function remove(path: string): Promise<void> {
  forgetDocs();
  await request(`${BASE()}/${path}`, { method: 'DELETE' }, { auth: true });
}

/** How many documents match (an aggregation: about one read per 1,000 documents). */
export async function count(collection: string, where: [string, Op, any][], parent = ''): Promise<number> {
  const filters = where.map(([field, op, value]) => ({ fieldFilter: { field: { fieldPath: field }, op: OPS[op], value: toValue(value) } }));
  const structuredQuery: Record<string, any> = { from: [{ collectionId: collection }] };
  if (filters.length === 1) structuredQuery.where = filters[0];
  if (filters.length > 1) structuredQuery.where = { compositeFilter: { op: 'AND', filters } };
  const rows = await request<any[]>(`${BASE()}${parent ? `/${parent}` : ''}:runAggregationQuery`, {
    method: 'POST', body: JSON.stringify({ structuredAggregationQuery: { structuredQuery, aggregations: [{ alias: 'n', count: {} }] } }),
  }, { auth: true });
  return Number(rows?.[0]?.result?.aggregateFields?.n?.integerValue || 0);
}

/** Calls a backend function (firebase/functions) as the signed-in reader. */
export async function call<T>(name: string, data: Record<string, any> = {}): Promise<T> {
  forgetDocs();
  const body = await request<{ result?: T; error?: { message: string; status: string } }>(`${FUNCTIONS()}/${name}`, { method: 'POST', body: JSON.stringify({ data }) }, { auth: true })
    .catch((e: CloudError) => {
      if (e.code === '404') throw new CloudError('This feature is not switched on yet.', 'not-deployed');
      throw e;
    });
  if (body?.error) throw new CloudError(body.error.message, body.error.status);
  return body?.result as T;
}

// ---------- Storage ----------
/** Uploads a file from the phone (a file:// URI) to Storage; the rules check who may write where. */
export async function upload(path: string, uri: string, contentType: string): Promise<void> {
  const token = await idToken(true);
  const blob = await (await fetch(uri)).blob();
  const r = await fetch(`https://firebasestorage.googleapis.com/v0/b/${bucket()}/o?uploadType=media&name=${encodeURIComponent(path)}`, {
    method: 'POST', headers: { Authorization: `Firebase ${token}`, 'Content-Type': contentType }, body: blob,
  }).catch(() => null);
  if (!r) throw new CloudError('No connection. Try again when you are online.', 'offline');
  if (!r.ok) throw new CloudError(r.status === 403 ? 'You may not upload here.' : `Upload failed (${r.status}).`, String(r.status));
}

/** An image source for a stored file: public files load directly; others carry the reader's token. */
export function mediaSource(path: string, token: string | null): { uri: string; headers?: Record<string, string> } {
  const uri = `https://firebasestorage.googleapis.com/v0/b/${bucket()}/o/${encodeURIComponent(path)}?alt=media`;
  return token ? { uri, headers: { Authorization: `Firebase ${token}` } } : { uri };
}
