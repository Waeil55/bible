// Pastoral safety (lib/safety.js) and the owner's AI switch (lib/platform.js, lib/providers.js).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const safety = require('../lib/safety');
const platform = require('../lib/platform');

test('crisis questions are recognised in English and Arabic, however the Arabic letters are typed', () => {
  for (const q of ['I want to kill myself', 'Is suicide a sin? I keep thinking about it', 'I just want to die', 'I have been cutting myself', "I don't want to live anymore"]) {
    assert.equal(safety.crisis(q), 'selfharm', q);
  }
  for (const q of ['أفكر في الانتحار', 'عايز اموت', 'لا أريد أن أعيش', 'أريد أن أنهي حياتي', 'أؤذي نفسي كل يوم']) {
    assert.equal(safety.crisis(q), 'selfharm', q);
  }
  for (const q of ['My uncle abused me', 'someone is molesting my sister', 'أبي يضربني', 'تعرضت للتحرش']) {
    assert.equal(safety.crisis(q), 'abuse', q);
  }
});

test('ordinary Bible questions are not mistaken for a crisis', () => {
  for (const q of ['Why did Judas die?', 'What does John 3:16 mean?', 'Did Jesus die on the cross?', 'Explain Romans 6:23, the wages of sin is death',
    'ماذا يعني موت المسيح؟', 'لماذا قتل قايين هابيل؟', 'Who killed Goliath?', 'What is the abuse of power in 1 Samuel 8?']) {
    assert.equal(safety.crisis(q), null, q);
  }
});

test('the message points to people and real crisis lines, in the reader\'s language', () => {
  const en = safety.message('selfharm', 'en');
  assert.match(en, /988/);
  assert.match(en, /priest/);
  const ar = safety.message('selfharm', 'ar');
  assert.match(ar, /0800 888 0700/);
  assert.match(ar, /الكاهن/);
  assert.match(safety.message('abuse', 'ar'), /16000/);
});

test('the AI switch: on without a project; off when config/platform says so; the last value survives an outage', async () => {
  const realFetch = global.fetch;
  delete process.env.FIREBASE_PROJECT_ID;
  platform.reset();
  assert.equal(await platform.aiEnabled(), true);
  process.env.FIREBASE_PROJECT_ID = 'test-project';
  try {
    global.fetch = async () => new Response(JSON.stringify({ fields: { aiEnabled: { booleanValue: false } } }), { status: 200 });
    platform.reset();
    assert.equal(await platform.aiEnabled(), false);
    const providers = require('../lib/providers');
    assert.equal((await providers.active()).id, 'builtin');
    // a reader's own Gemini key is theirs to use
    assert.equal((await providers.active({ geminiKey: 'readers-key' })).id, 'gemini');
    global.fetch = async () => { throw new Error('offline'); };
    platform.reset();
    assert.equal(await platform.aiEnabled(), true); // never stops answers because Firestore could not be reached
  } finally {
    global.fetch = realFetch;
    delete process.env.FIREBASE_PROJECT_ID;
    platform.reset();
  }
});

// Google's streamGenerateContent API, played back: the request it documents and a reply split mid-line, as the network
// delivers it. A live call needs a key (GEMINI_API_KEY on the helper, or the reader's own in Settings).
test('Gemini: the request Google expects, and a streamed answer read across broken chunks', async () => {
  const realFetch = global.fetch;
  const sent = [];
  const sse = [
    'data: {"candidates":[{"content":{"parts":[{"text":"In the beginning "}],"role":"model"}}]}\n\n',
    'data: {"candidates":[{"content":{"parts":[{"text":"was the Word"}],"role":"model"}}]}\n\n',
    'data: {"candidates":[{"content":{"parts":[],"role":"model"},"finishReason":"STOP"}]}\n\n',
  ].join('');
  const chunks = [sse.slice(0, 37), sse.slice(37, 120), sse.slice(120)];
  try {
    global.fetch = async (url, init) => {
      sent.push({ url, init });
      return new Response(new ReadableStream({ start(c) { for (const x of chunks) c.enqueue(new TextEncoder().encode(x)); c.close(); } }), { status: 200 });
    };
    const { streamGemini } = require('../lib/providers');
    const deltas = [];
    const r = await streamGemini({ model: 'gemini-flash-latest', system: 'Answer from the Fathers.', key: 'readers-key',
      messages: [{ role: 'user', content: 'John 1:1?' }, { role: 'assistant', content: 'It speaks of Christ.' }, { role: 'user', content: 'More?' }] }, (t) => deltas.push(t));
    assert.equal(r.text, 'In the beginning was the Word');
    assert.deepEqual(deltas, ['In the beginning ', 'was the Word']);
    assert.equal(sent[0].url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:streamGenerateContent?alt=sse');
    assert.equal(sent[0].init.headers['x-goog-api-key'], 'readers-key');
    const body = JSON.parse(sent[0].init.body);
    assert.deepEqual(body.systemInstruction, { parts: [{ text: 'Answer from the Fathers.' }] });
    assert.deepEqual(body.contents.map((m) => m.role), ['user', 'model', 'user']);
    assert.equal(body.contents[2].parts[0].text, 'More?');

    // a refused key surfaces Google's message instead of an empty answer
    global.fetch = async () => new Response('{"error":{"code":400,"message":"API key not valid."}}', { status: 400 });
    await assert.rejects(streamGemini({ model: 'gemini-flash-latest', system: '', key: 'bad', messages: [{ role: 'user', content: 'x' }] }), /Gemini error 400: .*API key not valid/);
  } finally {
    global.fetch = realFetch;
  }
});
