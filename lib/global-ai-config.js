const ENV_KEYS = {
  gemini: 'GEMINI_API_KEY',
  openai: 'OPENAI_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
};
const CACHE_MS = 30_000;

let syncedAt = 0;
let failedAt = 0;
let warnedMissingSecret = false;
let pending = null;

async function syncGlobalAIConfig() {
  const project = process.env.FIREBASE_PROJECT_ID;
  const secret = process.env.HELPER_CONFIG_KEY;
  if (!project) return null;
  if (!secret) {
    if (!warnedMissingSecret) {
      console.error('Global AI configuration is unavailable: HELPER_CONFIG_KEY is not set.');
      warnedMissingSecret = true;
    }
    return null;
  }
  if (Date.now() - syncedAt < CACHE_MS || Date.now() - failedAt < CACHE_MS) return pending;
  if (pending) return pending;

  pending = (async () => {
    try {
      const url = process.env.AI_CONFIG_URL || `https://us-central1-${encodeURIComponent(project)}.cloudfunctions.net/helperAIConfig`;
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${secret}` },
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) throw new Error(`configuration service returned ${response.status}`);
      const config = await response.json();
      // the owner's service keys (Owner → Settings → Service keys) the helper uses
      if (config.keys && typeof config.keys.horde === 'string' && config.keys.horde) process.env.HORDE_API_KEY = config.keys.horde;
      if (config.configured) {
        if (!['builtin', ...Object.keys(ENV_KEYS)].includes(config.provider)) throw new Error('unsupported provider in global AI configuration');
        if (config.provider !== 'builtin' && (typeof config.apiKey !== 'string' || !config.apiKey)) throw new Error('global AI key is missing');
        process.env.AI_PROVIDER = config.provider;
        const keyName = ENV_KEYS[config.provider];
        if (keyName) process.env[keyName] = config.apiKey;
      }
      syncedAt = Date.now();
      failedAt = 0;
    } catch (error) {
      console.error('Global AI configuration could not be refreshed:', error instanceof Error ? error.message : String(error));
      failedAt = Date.now();
    } finally {
      pending = null;
    }
  })();
  return pending;
}

module.exports = { syncGlobalAIConfig };
