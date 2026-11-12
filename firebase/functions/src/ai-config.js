const { onCall, onRequest, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const { timingSafeEqual } = require('crypto');
const { db, FieldValue, requireOwner, audit } = require('./common');

const HELPER_CONFIG_KEY = defineSecret('HELPER_CONFIG_KEY');
const CONFIG_PATH = 'private/globalAI';
const PROVIDERS = new Set(['builtin', 'gemini', 'openai', 'anthropic']);

exports.getGlobalAIConfig = onCall(async (request) => {
  requireOwner(request);
  const snap = await db.doc(CONFIG_PATH).get();
  return {
    provider: snap.exists ? snap.get('provider') : 'builtin',
    configured: snap.exists && snap.get('provider') !== 'builtin' && Boolean(snap.get('apiKey')),
  };
});

exports.setGlobalAIConfig = onCall(async (request) => {
  const c = requireOwner(request);
  const data = request.data || {};
  const provider = String(data.provider || '');
  if (!PROVIDERS.has(provider)) throw new HttpsError('invalid-argument', 'Choose a supported AI provider.');

  const ref = db.doc(CONFIG_PATH);
  if (provider === 'builtin') {
    await ref.set({ provider, apiKey: FieldValue.delete(), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  } else {
    let apiKey = typeof data.apiKey === 'string' ? data.apiKey.trim() : '';
    if (!apiKey) {
      const current = await ref.get();
      if (current.exists && current.get('provider') === provider) apiKey = current.get('apiKey') || '';
    }
    if (!apiKey || apiKey.length > 500 || /[\u0000-\u001f\u007f]/.test(apiKey)) {
      throw new HttpsError('invalid-argument', 'Enter a valid API key for the selected provider.');
    }
    await ref.set({ provider, apiKey, updatedAt: FieldValue.serverTimestamp() });
  }
  await audit('ai.configChanged', c, { provider });
  return { provider, configured: provider !== 'builtin' };
});

function matchesSecret(received, expected) {
  if (!received || !expected) return false;
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

exports.helperAIConfig = onRequest({ secrets: [HELPER_CONFIG_KEY] }, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') return res.status(405).send('Method not allowed.');

  const expected = HELPER_CONFIG_KEY.value();
  if (!expected || expected.length < 32) return res.status(503).send('Not available.');
  if (!matchesSecret(req.get('authorization'), `Bearer ${expected}`)) return res.status(401).send('Not available.');

  const snap = await db.doc(CONFIG_PATH).get();
  // the owner's other service keys the helper uses (pictures)
  const horde = await require('./service-keys')._internal.serviceKey('horde');
  const keys = horde ? { horde } : {};
  if (!snap.exists) return res.status(200).json({ configured: false, keys });
  const provider = snap.get('provider');
  const apiKey = snap.get('apiKey');
  if (!PROVIDERS.has(provider) || (provider !== 'builtin' && typeof apiKey !== 'string')) {
    return res.status(500).send('Configuration unavailable.');
  }
  return res.status(200).json({ configured: true, provider, apiKey: apiKey || '', keys });
});
