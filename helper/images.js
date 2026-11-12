// AI pictures to go behind a shared verse, made with the OpenAI key kept on this server (never in the app). They are
// offered only when the key may use an image model: OPENAI_IMAGE_MODEL, else the first image model the key lists.
//   IMAGE_LIMIT     pictures per device per day (default 8)
'use strict';

const LIMIT = Number(process.env.IMAGE_LIMIT || 8);
const DAY = 24 * 60 * 60 * 1000;
let model; // undefined: not checked yet; null: none the key may use
let checking = null;

/** The image model this server may use, or null. Checked once (again after a failed check). */
async function imageModel() {
  if (model !== undefined) return model;
  const key = process.env.OPENAI_API_KEY;
  if (!key) return (model = null);
  if (process.env.OPENAI_IMAGE_MODEL) return (model = process.env.OPENAI_IMAGE_MODEL);
  checking = checking || (async () => {
    try {
      const res = await fetch('https://api.openai.com/v1/models', { headers: { Authorization: `Bearer ${key}` } });
      if (!res.ok) return null;
      const ids = ((await res.json()).data || []).map(m => m.id).filter(id => /image/i.test(id)).sort();
      model = ids.find(id => /^gpt-image/i.test(id)) || ids[0] || null;
      return model;
    } catch {
      return null; // offline for a moment: checked again next time
    } finally {
      checking = null;
    }
  })();
  return checking;
}

const made = new Map(); // device -> times of its pictures today
function allowedPicture(ip) {
  const now = Date.now();
  const recent = (made.get(ip) || []).filter(t => now - t < DAY);
  if (recent.length >= LIMIT) return false;
  recent.push(now); made.set(ip, recent);
  if (made.size > 5000) made.clear();
  return true;
}

/** What the picture should be: reverent, calm, no words, no faces (a symbol or a scene for the verse). */
function prompt(text, ref) {
  return [
    `A reverent, beautiful picture to go behind this Bible verse in a Coptic Orthodox Bible app: "${text}" (${ref}).`,
    'Show a peaceful scene or Christian symbol that suits the verse, such as light, sky, a landscape, the Cross, a church, an open Bible, a lamb, a dove, a vine or candles.',
    'Soft, warm and calm, with gentle light and no busy detail, so white words written over it stay easy to read.',
    'No text, letters, numbers or words anywhere in the picture. No faces or figures of Christ, the saints or any person.',
    'Painterly and of high quality.',
  ].join(' ');
}

const cache = new Map(); // the latest pictures, by verse
/** A picture for these verses, as a data address (data:image/…;base64,…). */
async function picture({ text, ref }) {
  const m = await imageModel();
  if (!m) throw Object.assign(new Error('pictures are not available on this server'), { code: 'UNAVAILABLE' });
  const k = `${ref}|${text.slice(0, 300)}`;
  if (cache.has(k)) return cache.get(k);
  const call = (extra) => fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: m, prompt: prompt(text, ref), size: '1024x1536', n: 1, ...extra }),
  });
  // a smaller JPEG where the model allows it; otherwise its own defaults
  let res = await call({ quality: 'medium', output_format: 'jpeg', output_compression: 82 });
  if (res.status === 400) res = await call({});
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error((j.error && j.error.message) || `images ${res.status}`), { code: 'IMAGE' });
  const d = j.data && j.data[0];
  let image = null;
  if (d && d.b64_json) image = `data:image/${d.b64_json.startsWith('/9j') ? 'jpeg' : 'png'};base64,${d.b64_json}`;
  else if (d && d.url) {
    const r = await fetch(d.url);
    image = `data:${r.headers.get('content-type') || 'image/png'};base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}`;
  }
  if (!image) throw Object.assign(new Error('no picture came back'), { code: 'IMAGE' });
  cache.set(k, image);
  if (cache.size > 30) cache.delete(cache.keys().next().value);
  return image;
}

// ---------- without an OpenAI image model: the AI Horde (https://aihorde.net) ----------
// A free, volunteer-run Stable Diffusion service that takes anonymous requests (they wait in a queue, usually one to
// three minutes; when it has no room for anonymous requests this server keeps asking for up to five minutes). A job is
// started here and the app asks how it is going until the picture is ready. HORDE_API_KEY (free at
// https://aihorde.net/register) gives priority and is never refused for room.
const HORDE = 'https://aihorde.net/api/v2';
// read each time: the owner can set the key in the owner console while the helper runs (lib/global-ai-config.js)
const hordeHead = () => ({ apikey: process.env.HORDE_API_KEY || '0000000000', 'Content-Type': 'application/json', 'Client-Agent': 'agape-bible:1.0:helper' });
const jobs = new Map(); // our job id -> { horde, at, key }
// the picture's words: the scene for the verse, then (after ###) what must not be in it
function hordePrompt(text, ref) {
  const verse = `${text}`.replace(/\s+/g, ' ').slice(0, 300);
  return `reverent christian art for the bible verse "${verse}" (${ref}), a peaceful scene or symbol such as warm sunrise light, sky, hills, a simple cross, a church dome, an open bible, a dove, a lamb, a vine or candles, soft golden light, calm, painterly, highly detailed, beautiful ### text, letters, words, watermark, signature, people, faces, hands, nudity, gore, ugly, blurry, frame`;
}
// a Horde request: its id, or why there is none (busy: no room for anonymous requests now, try again shortly)
async function submit(text, ref) {
  const res = await fetch(`${HORDE}/generate/async`, {
    method: 'POST', headers: hordeHead(),
    body: JSON.stringify({ prompt: hordePrompt(text, ref), params: { width: 512, height: 640, steps: 25, n: 1, sampler_name: 'k_euler_a', cfg_scale: 7, karras: true }, nsfw: false, censor_nsfw: true, r2: true, models: [] }),
  });
  const j = await res.json().catch(() => ({}));
  if (res.ok && j.id) return { id: j.id };
  return { busy: res.status === 429 || res.status === 503, why: j.message || `horde ${res.status}` };
}
const RETRY_MS = 8000;
const RETRY_FOR = 5 * 60 * 1000;
async function startJob({ text, ref }) {
  const key = `${ref}|${text.slice(0, 300)}`;
  if (cache.has(key)) return { id: null, image: cache.get(key) };
  const first = await submit(text, ref);
  if (!first.id && !first.busy) throw Object.assign(new Error(first.why), { code: 'IMAGE' });
  const id = require('crypto').randomBytes(9).toString('hex');
  const job = { horde: first.id || null, at: Date.now(), key, error: null };
  jobs.set(id, job);
  if (jobs.size > 500) jobs.delete(jobs.keys().next().value);
  // no room yet: asked again in the background until there is, or for at most RETRY_FOR
  if (!job.horde) {
    (async () => {
      while (!job.horde && !job.error && Date.now() - job.at < RETRY_FOR) {
        await new Promise((ok) => setTimeout(ok, RETRY_MS));
        const r = await submit(text, ref).catch((e) => ({ busy: true, why: e.message }));
        if (r.id) job.horde = r.id;
        else if (!r.busy) job.error = r.why;
      }
      if (!job.horde && !job.error) job.error = 'the AI painters are busy';
    })();
  }
  return { id };
}
/** How a job is going: { done: false, queue, wait } or { done: true, image } (a data address). */
async function checkJob(id) {
  const job = jobs.get(id);
  if (!job) throw Object.assign(new Error('no such picture'), { code: 'GONE' });
  if (job.image) return { done: true, image: job.image };
  if (job.error) { jobs.delete(id); throw Object.assign(new Error(job.error), { code: 'IMAGE' }); }
  // still waiting for a free painter (queue -1)
  if (!job.horde) return { done: false, queue: -1, wait: 0 };
  const r = await fetch(`${HORDE}/generate/check/${job.horde}`, { headers: { 'Client-Agent': hordeHead()['Client-Agent'] } });
  const c = await r.json().catch(() => ({}));
  if (!r.ok || c.faulted || c.is_possible === false) { jobs.delete(id); throw Object.assign(new Error('the picture could not be made'), { code: 'IMAGE' }); }
  if (!c.done) return { done: false, queue: c.queue_position || 0, wait: c.wait_time || 0 };
  const s = await (await fetch(`${HORDE}/generate/status/${job.horde}`, { headers: { 'Client-Agent': hordeHead()['Client-Agent'] } })).json();
  const g = (s.generations || [])[0];
  if (!g || !g.img || g.censored) { jobs.delete(id); throw Object.assign(new Error('the picture could not be made'), { code: 'IMAGE' }); }
  const img = await fetch(g.img);
  if (!img.ok) throw Object.assign(new Error(`picture ${img.status}`), { code: 'IMAGE' });
  const image = `data:${img.headers.get('content-type') || 'image/webp'};base64,${Buffer.from(await img.arrayBuffer()).toString('base64')}`;
  job.image = image;
  cache.set(job.key, image);
  if (cache.size > 30) cache.delete(cache.keys().next().value);
  return { done: true, image };
}

module.exports = { imageModel, picture, allowedPicture, prompt, hordePrompt, startJob, checkJob, _reset: () => { model = undefined; cache.clear(); made.clear(); jobs.clear(); } };
