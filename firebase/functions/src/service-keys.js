// The owner's keys for outside services, set in the owner console (Owner → Settings → Service keys) instead of
// server files. Stored in private/serviceKeys, which the security rules let nobody read: only these functions do.
// A key set here wins over the same key in the functions' environment (YOUTUBE_API_KEY, HORDE_API_KEY).
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { db, FieldValue, requireOwner, audit } = require('./common');

const PATH = 'private/serviceKeys';
// name -> environment variable and a check that the key works (true, or the reason it does not)
const SERVICES = {
  youtube: {
    env: 'YOUTUBE_API_KEY',
    async check(key) {
      // videos.list for one video costs 1 quota unit
      const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=id&id=jNQXAC9IVRw&key=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(8000) });
      if (r.ok) return true;
      const body = await r.text();
      if (/API_KEY_INVALID|keyInvalid|API key not valid/i.test(body)) return 'This is not a valid Google API key.';
      if (/accessNotConfigured|has not been used|SERVICE_DISABLED/i.test(body)) return 'Turn on "YouTube Data API v3" for this key\'s Google Cloud project first.';
      if (/API_KEY_SERVICE_BLOCKED|blocked/i.test(body)) return 'This key is restricted to other APIs: allow YouTube Data API v3 for it.';
      if (/quota/i.test(body)) return true; // valid, only out of quota today
      return `YouTube answered ${r.status}.`;
    },
  },
  horde: {
    env: 'HORDE_API_KEY',
    async check(key) {
      const r = await fetch('https://aihorde.net/api/v2/find_user', { headers: { apikey: key, 'Client-Agent': 'agape-bible:1.0:functions' }, signal: AbortSignal.timeout(8000) });
      return r.ok ? true : 'AI Horde does not know this key.';
    },
  },
};

let cache = null;
let cachedAt = 0;

/** All stored keys (cached for a minute). */
async function storedKeys() {
  if (cache && Date.now() - cachedAt < 60_000) return cache;
  const snap = await db.doc(PATH).get();
  cache = snap.exists ? snap.data() : {};
  cachedAt = Date.now();
  return cache;
}

/** The key for a service: the owner's, else the environment's, else ''. */
async function serviceKey(name) {
  const s = SERVICES[name];
  if (!s) return '';
  const stored = await storedKeys().catch(() => ({}));
  return (typeof stored[name] === 'string' && stored[name]) || process.env[s.env] || '';
}

const tail = (k) => (k ? `…${k.slice(-4)}` : '');

async function status() {
  const stored = await storedKeys();
  const out = {};
  for (const [name, s] of Object.entries(SERVICES)) {
    const own = typeof stored[name] === 'string' ? stored[name] : '';
    const key = own || process.env[s.env] || '';
    out[name] = { configured: Boolean(key), source: own ? 'console' : key ? 'server' : 'none', hint: tail(key) };
  }
  return out;
}

exports.getServiceKeys = onCall(async (request) => {
  requireOwner(request);
  return status();
});

/** { name, key }: saves a key after checking it works; an empty key removes the owner's one. */
exports.setServiceKey = onCall(async (request) => {
  const c = requireOwner(request);
  const name = String(request.data?.name || '');
  const s = SERVICES[name];
  if (!s) throw new HttpsError('invalid-argument', 'Unknown service.');
  const key = typeof request.data?.key === 'string' ? request.data.key.trim() : '';
  const ref = db.doc(PATH);
  if (!key) {
    await ref.set({ [name]: FieldValue.delete(), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  } else {
    if (key.length > 300 || /[\s\u0000-\u001f\u007f]/.test(key)) throw new HttpsError('invalid-argument', 'That does not look like a key.');
    let ok;
    try {
      ok = await s.check(key);
    } catch {
      ok = 'The service could not be reached to check the key. Try again.';
    }
    if (ok !== true) throw new HttpsError('failed-precondition', ok);
    await ref.set({ [name]: key, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  }
  cache = null;
  await audit(key ? 'keys.set' : 'keys.removed', c, { service: name });
  return status();
});

exports._internal = { serviceKey, storedKeys, SERVICES };
