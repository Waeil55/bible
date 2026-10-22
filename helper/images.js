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

module.exports = { imageModel, picture, allowedPicture, prompt, _reset: () => { model = undefined; cache.clear(); made.clear(); } };
