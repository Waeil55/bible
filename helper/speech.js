// A human voice for "Listen" in the app, made with the OpenAI key kept on this server (never in the app). Offered only
// when the key may use a voice model: OPENAI_TTS_MODEL, else the first one the key lists (gpt-4o-mini-tts first, which
// can be told how to read). Without one the app reads with the phone's own best voice.
//   POST /api/speech { text, lang } -> { url: '/api/speech/<id>.mp3' }, then GET that address for the sound.
//   VOICE_LIMIT   pieces per device per day (default 150)
'use strict';
const crypto = require('crypto');

const LIMIT = Number(process.env.VOICE_LIMIT || 150);
const DAY = 24 * 60 * 60 * 1000;
let model; // undefined: not checked yet; null: none the key may use
let checking = null;

/** The voice model this server may use, or null. Checked once (again after a failed check). */
async function speechModel() {
  if (model !== undefined) return model;
  const key = process.env.OPENAI_API_KEY;
  if (!key) return (model = null);
  if (process.env.OPENAI_TTS_MODEL) return (model = process.env.OPENAI_TTS_MODEL);
  checking = checking || (async () => {
    try {
      const res = await fetch('https://api.openai.com/v1/models', { headers: { Authorization: `Bearer ${key}` } });
      if (!res.ok) return null;
      const ids = ((await res.json()).data || []).map(m => m.id).filter(id => /tts/i.test(id)).sort();
      model = ids.find(id => /^gpt-.*tts/i.test(id)) || ids.find(id => /^tts-1-hd/.test(id)) || ids[0] || null;
      return model;
    } catch {
      return null; // offline for a moment: checked again next time
    } finally {
      checking = null;
    }
  })();
  return checking;
}

const used = new Map(); // device -> times of its pieces today
function allowedSpeech(ip) {
  const now = Date.now();
  const recent = (used.get(ip) || []).filter(t => now - t < DAY);
  if (recent.length >= LIMIT) return false;
  recent.push(now); used.set(ip, recent);
  if (used.size > 5000) used.clear();
  return true;
}

// how it is read: slowly, warmly, reverently, a man's voice
const HOW = {
  ar: 'اقرأ بالعربية الفصحى بصوت رجل هادئ ودافئ ووقور، كما يقرأ كاهن الكتاب المقدس في الكنيسة، بتمهّل ووقفات طبيعية بين الجمل.',
  en: 'Read in a calm, warm and reverent man\'s voice, as a priest reads Holy Scripture in church: unhurried, with natural pauses between sentences.',
};

const sounds = new Map(); // id -> { audio, at }, the latest 30, by the words they say
const byText = new Map(); // the words -> id
/** The sound of these words (mp3), made once and kept a while: its id. */
async function speak({ text, lang }) {
  const m = await speechModel();
  if (!m) throw Object.assign(new Error('the voice is not available on this server'), { code: 'UNAVAILABLE' });
  const L = lang === 'ar' ? 'ar' : 'en';
  const words = `${L}|${text}`;
  if (byText.has(words) && sounds.has(byText.get(words))) return byText.get(words);
  const body = { model: m, voice: 'onyx', input: text, response_format: 'mp3' };
  if (/^gpt-/i.test(m)) body.instructions = HOW[L];
  const res = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw Object.assign(new Error(`speech ${res.status}: ${(await res.text()).slice(0, 200)}`), { code: 'SPEECH' });
  const audio = Buffer.from(await res.arrayBuffer());
  const id = crypto.randomBytes(9).toString('hex');
  sounds.set(id, { audio, at: Date.now() });
  byText.set(words, id);
  while (sounds.size > 30) { const old = sounds.keys().next().value; sounds.delete(old); }
  if (byText.size > 60) byText.delete(byText.keys().next().value);
  return id;
}
const sound = (id) => (sounds.get(id) || {}).audio || null;

module.exports = { speechModel, allowedSpeech, speak, sound, HOW, _reset: () => { model = undefined; sounds.clear(); byText.clear(); used.clear(); } };
