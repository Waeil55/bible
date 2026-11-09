const { test } = require('node:test');
const assert = require('node:assert/strict');
const { syncGlobalAIConfig } = require('../lib/global-ai-config');

test('the helper fetches the owner-selected provider using only its shared secret', async () => {
  const keys = ['FIREBASE_PROJECT_ID', 'HELPER_CONFIG_KEY', 'AI_CONFIG_URL', 'AI_PROVIDER', 'GEMINI_API_KEY'];
  const saved = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  const realFetch = global.fetch;
  const requests = [];
  try {
    process.env.FIREBASE_PROJECT_ID = 'demo-project';
    process.env.HELPER_CONFIG_KEY = 'test-helper-config-secret';
    process.env.AI_CONFIG_URL = 'https://config.example/helperAIConfig';
    process.env.AI_PROVIDER = 'openai';
    global.fetch = async (url, init) => {
      requests.push({ url, init });
      return new Response(JSON.stringify({ configured: true, provider: 'gemini', apiKey: 'owner-managed-key' }), { status: 200 });
    };

    await syncGlobalAIConfig();
    await syncGlobalAIConfig();

    assert.equal(requests.length, 1);
    assert.equal(requests[0].url, 'https://config.example/helperAIConfig');
    assert.equal(requests[0].init.headers.Authorization, 'Bearer test-helper-config-secret');
    assert.equal(JSON.stringify(requests[0].init).includes('owner-managed-key'), false);
    assert.equal(process.env.AI_PROVIDER, 'gemini');
    assert.equal(process.env.GEMINI_API_KEY, 'owner-managed-key');
  } finally {
    global.fetch = realFetch;
    for (const key of keys) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  }
});
