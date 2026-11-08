// Shared pieces of the trusted backend: who is calling, what they may do, the platform settings, rate limits and
// the audit log. Every callable checks the caller's real role here; nothing the app sends is taken as proof.
const { initializeApp, getApps } = require('firebase-admin/app');
const { getFirestore, FieldValue, Timestamp } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');
const { HttpsError } = require('firebase-functions/v2/https');
const { setGlobalOptions } = require('firebase-functions/v2');

if (!getApps().length) initializeApp();

// CLAUDE.md: never idle instances (0), never more than 2, CPU only while a request runs (Cloud Run's default for
// gen-2 functions). One whole vCPU lets an instance serve up to 40 requests at once (below 1 vCPU, Cloud Functions
// serves one at a time, so two instances would mean two readers at a time); billing still stops between requests.
setGlobalOptions({ region: 'us-central1', minInstances: 0, maxInstances: 2, cpu: 1, concurrency: 40, memory: '512MiB', timeoutSeconds: 60 });

const db = getFirestore();
const auth = getAuth();

/** The platform settings (config/platform), with safe defaults for every value the owner has not set. */
const DEFAULTS = {
  inviteTtlHours: 24,
  pastorInvitesPerDay: 3,
  pastorInvitesTotal: 10,
  teacherInvitesPerDay: 10,
  pastorInvitedChurchNeedsApproval: true,
  autoHideReports: 3,
  commentCooldownSeconds: 15,
  commentsPerDay: 60,
  // Announcements a pastor or teacher sends to their church's phones in a day; more still show in the church.
  announcementsPerDay: 5,
  // Wrong class codes (joinClass) per person: a 4-digit code has 10,000 values, so guessing has to stay slow.
  classCodeTries: 5,
  classCodeTriesPerDay: 20,
  storyHours: 24,
  uploadsEnabled: true,
  // SafeSearch on every photo (Cloud Vision: the first 1,000 a month free, then about $1.50 per 1,000; docs/COSTS.md)
  safeSearch: true,
  youtubeSyncEnabled: true,
  aiEnabled: true,
  commentsEnabled: true,
  churchRequestsEnabled: true,
  // The emergency stop: nobody but the owner adds anything to the church network (config/frozen mirrors it for the rules).
  networkFrozen: false,
};
/** The lowest and highest value of each limit. Class codes stay hard to guess, whatever the owner sets. */
const LIMITS = {
  inviteTtlHours: [1, 168],
  pastorInvitesPerDay: [0, 100],
  pastorInvitesTotal: [0, 10000],
  teacherInvitesPerDay: [0, 200],
  autoHideReports: [0, 1000],
  commentCooldownSeconds: [0, 3600],
  commentsPerDay: [0, 10000],
  announcementsPerDay: [0, 100],
  classCodeTries: [1, 20],
  classCodeTriesPerDay: [1, 200],
  storyHours: [1, 168],
};
let cached = null;
async function config() {
  if (cached && Date.now() - cached.at < 60_000) return cached.value;
  const snap = await db.doc('config/platform').get();
  const value = { ...DEFAULTS, ...(snap.exists ? snap.data() : {}) };
  cached = { at: Date.now(), value };
  return value;
}
const forgetConfig = () => (cached = null);

/** The signed-in caller, or a refusal. `verified` additionally requires a confirmed email address. */
function caller(request, { verified = false } = {}) {
  const a = request.auth;
  if (!a || !a.uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  const email = String(a.token.email || '').toLowerCase();
  if (verified && (!email || a.token.email_verified !== true)) {
    throw new HttpsError('failed-precondition', 'Confirm your email address first (Profile → Resend confirmation email).');
  }
  return { uid: a.uid, email, owner: a.token.owner === true, name: String(a.token.name || email.split('@')[0] || 'Reader') };
}

function requireOwner(request) {
  const c = caller(request);
  if (!c.owner) throw new HttpsError('permission-denied', 'Only the platform owner can do this.');
  return c;
}

/** Refuses new content from an account the owner suspended, and from everyone but the owner while the network is frozen. */
async function requireOpen(c) {
  if (c.owner) return;
  // Read fresh, not from the settings kept for a minute: an emergency stop has to work at once.
  const [frozen, suspended] = await Promise.all([db.doc('config/frozen').get(), db.doc(`suspended/${c.uid}`).get()]);
  if (suspended.exists) throw new HttpsError('permission-denied', 'This account is suspended.');
  if (frozen.exists) throw new HttpsError('unavailable', 'The church network is paused for a short while. Please try again later.');
}

const membershipId = (churchId, uid) => `${churchId}_${uid}`;

/** The caller's membership in a church, read on the server (never from the request). */
async function membershipOf(churchId, uid, tx) {
  const ref = db.doc(`memberships/${membershipId(churchId, uid)}`);
  const snap = tx ? await tx.get(ref) : await ref.get();
  return snap.exists ? snap.data() : null;
}

/** Refuses unless the caller is an active pastor (or one of `roles`) of an active church; the owner may act anywhere. */
async function requireChurchRole(c, churchId, roles = ['pastor'], tx) {
  if (typeof churchId !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(churchId)) throw new HttpsError('invalid-argument', 'Unknown church.');
  const churchRef = db.doc(`churches/${churchId}`);
  const church = tx ? await tx.get(churchRef) : await churchRef.get();
  if (!church.exists) throw new HttpsError('not-found', 'Unknown church.');
  if (c.owner) return { church: church.data(), membership: null };
  const m = await membershipOf(churchId, c.uid, tx);
  if (!m || m.status !== 'active' || !roles.includes(m.role)) throw new HttpsError('permission-denied', 'You do not have this permission in this church.');
  if (church.data().status !== 'active') throw new HttpsError('failed-precondition', 'This church is not active.');
  return { church: church.data(), membership: m };
}

/** One append-only line in the audit log (owner-readable; nobody can write it from the app). */
function audit(event, c, data = {}, tx) {
  const ref = db.collection('auditEvents').doc();
  const row = { event, by: c ? c.uid : 'system', at: FieldValue.serverTimestamp(), ...data };
  return tx ? tx.set(ref, row) : ref.set(row);
}

/**
 * A rate limit kept in rate/{uid}: at most `max` actions of `key` per `windowMs`, counted in a sliding bucket.
 * Runs in its own transaction so two requests at the same moment are both counted.
 */
async function rateLimit(uid, key, max, windowMs, message = 'Too many requests. Try again later.') {
  const ref = db.doc(`rate/${uid}`);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const now = Date.now();
    const list = ((snap.exists && snap.get(key)) || []).filter((t) => now - t < windowMs);
    if (list.length >= max) throw new HttpsError('resource-exhausted', message);
    list.push(now);
    tx.set(ref, { [key]: list.slice(-Math.max(max, 1)) }, { merge: true });
  });
}

/** A short in-app notification for one user, kept 60 days (Firestore TTL on expireAt, firestore.indexes.json). */
function notify(uid, kind, data, id) {
  if (!uid) return null;
  const col = db.collection(`users/${uid}/notifications`);
  const ref = id ? col.doc(id) : col.doc();
  return ref.set(
    { ...data, kind, read: false, createdAt: FieldValue.serverTimestamp(), expireAt: Timestamp.fromMillis(Date.now() + 60 * 86_400_000) },
    { merge: true },
  );
}

/** Plain text from the app: trimmed, control characters removed, within a length. */
function cleanText(v, max, field = 'text', { required = true } = {}) {
  const s = String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (required && !s) throw new HttpsError('invalid-argument', `The ${field} is empty.`);
  if (s.length > max) throw new HttpsError('invalid-argument', `The ${field} is too long (at most ${max} characters).`);
  return s;
}

const LINK = /(https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(com|net|org|io|me|ly|xyz|info|ru|cn|tk|top|click|link)\b/i;

/** Lower-cased words for church search (name, city, country, language), prefixes included so typing finds them. */
function searchTokens(...parts) {
  const out = new Set();
  for (const p of parts) {
    for (const w of String(p || '').toLowerCase().normalize('NFKC').split(/[\s,.;:!?()"'«»\-–—/]+/)) {
      if (w.length < 2) continue;
      for (let i = 2; i <= Math.min(w.length, 12); i++) out.add(w.slice(0, i));
    }
  }
  return [...out].slice(0, 200);
}

module.exports = {
  db, auth, FieldValue, Timestamp, HttpsError, DEFAULTS, LIMITS, config, forgetConfig, caller, requireOwner, requireOpen, membershipId,
  membershipOf, requireChurchRole, audit, rateLimit, notify, cleanText, LINK, searchTokens,
};
