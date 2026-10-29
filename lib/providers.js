// Optional AI engines for the Bible Helper. The helper works without any of them (built-in answers
// from the stored explanations); an engine only rewrites those same explanations into a fuller answer.
//   ollama    - a model running on this computer (free forever, works offline): https://ollama.com
//   gemini    - Google AI Studio free-tier key (GEMINI_API_KEY): https://aistudio.google.com/apikey
//   openai    - OpenAI, GPT-6 Luna by default (OPENAI_API_KEY), paid
//   anthropic - Claude (ANTHROPIC_API_KEY), paid
// Choose with AI_PROVIDER=ollama|gemini|openai|anthropic|builtin, or leave it unset: then a Gemini key is
// used if present, then an OpenAI key, then a Claude key, otherwise the built-in answers.

const OLLAMA_URL = (process.env.OLLAMA_URL || 'http://localhost:11434').replace(/\/$/, '');
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-flash-latest';
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-6-luna';

let ollamaCache = { at: 0, models: null };
async function ollamaModels() {
  if (Date.now() - ollamaCache.at < 30000) return ollamaCache.models;
  let models = null;
  try {
    const r = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(800) });
    if (r.ok) models = ((await r.json()).models || []).map(m => m.name);
  } catch { /* not running */ }
  ollamaCache = { at: Date.now(), models };
  return models;
}

// Which engine is active right now: { id, label, model, key } (id 'builtin' when none).
// geminiKey: a Gemini key the reader saved in the app (kept in their browser); it comes first.
async function active({ geminiKey } = {}) {
  if (geminiKey) return { id: 'gemini', label: `Google Gemini · ${GEMINI_MODEL}`, model: GEMINI_MODEL, key: geminiKey };
  // The owner (or the budget guard) switched the paid AI off: answers come from the built-in engine (lib/platform.js).
  if (!(await require('./platform').aiEnabled())) return { id: 'builtin', label: 'Built-in' };
  const want = (process.env.AI_PROVIDER || '').toLowerCase();
  const tryOllama = async () => {
    const models = await ollamaModels();
    if (!models || !models.length) return null;
    const model = process.env.OLLAMA_MODEL && models.some(m => m.startsWith(process.env.OLLAMA_MODEL)) ? process.env.OLLAMA_MODEL : models[0];
    return { id: 'ollama', label: `Ollama · ${model} (on this computer)`, model };
  };
  const gemini = process.env.GEMINI_API_KEY ? { id: 'gemini', label: `Google Gemini · ${GEMINI_MODEL}`, model: GEMINI_MODEL } : null;
  const openai = process.env.OPENAI_API_KEY ? { id: 'openai', label: `OpenAI · ${OPENAI_MODEL}`, model: OPENAI_MODEL } : null;
  const anthropic = (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) ? { id: 'anthropic', label: 'Claude', model: process.env.CLAUDE_MODEL || 'claude-opus-5-5' } : null;
  if (want === 'builtin') return { id: 'builtin', label: 'Built-in' };
  if (want === 'ollama') return (await tryOllama()) || { id: 'builtin', label: 'Built-in' };
  if (want === 'gemini') return gemini || { id: 'builtin', label: 'Built-in' };
  if (want === 'openai') return openai || { id: 'builtin', label: 'Built-in' };
  if (want === 'anthropic') return anthropic || { id: 'builtin', label: 'Built-in' };
  // Automatic choice: a free Gemini key, then OpenAI, then Claude, else built-in answers. A local Ollama model is
  // used only when AI_PROVIDER=ollama is set, because on a computer without a strong graphics card
  // it can take many minutes per answer.
  return gemini || openai || anthropic || { id: 'builtin', label: 'Built-in' };
}

// Read a streamed HTTP body line by line.
async function* lines(res) {
  // a fetch without a readable body (React Native in the phone app): the whole reply at once, then its lines
  if (!res.body || typeof res.body.getReader !== 'function') { yield* (await res.text()).split('\n'); return; }
  const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i; while ((i = buf.indexOf('\n')) >= 0) { yield buf.slice(0, i); buf = buf.slice(i + 1); }
  }
  if (buf.trim()) yield buf;
}

async function streamOllama({ model, system, messages }, onDelta) {
  const res = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, stream: true, messages: [{ role: 'system', content: system }, ...messages], options: { num_ctx: 16384 } }),
  });
  if (!res.ok) throw new Error(`Ollama error ${res.status}: ${(await res.text()).slice(0, 200)}`);
  let text = '';
  for await (const line of lines(res)) {
    if (!line.trim()) continue;
    const j = JSON.parse(line);
    if (j.error) throw new Error('Ollama: ' + j.error);
    const t = j.message?.content || '';
    if (t) { text += t; onDelta && onDelta(t); }
  }
  return { text, model };
}

async function streamGemini({ model, system, messages, key }, onDelta) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key || process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: messages.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
    }),
  });
  if (!res.ok) throw new Error(`Gemini error ${res.status}: ${(await res.text()).slice(0, 300)}`);
  let text = '';
  for await (const line of lines(res)) {
    if (!line.startsWith('data:')) continue;
    const j = JSON.parse(line.slice(5));
    const t = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
    if (t) { text += t; onDelta && onDelta(t); }
  }
  return { text, model };
}

// effort: how long the model thinks before it writes ('none' | 'low' | 'medium' | 'high'), for the models that
// think; a model that does not take it is asked again without it.
async function streamOpenAI({ model, system, messages, effort }, onDelta) {
  const body = { model, stream: true, messages: [{ role: 'system', content: system }, ...messages] };
  if (effort) body.reasoning_effort = effort;
  const post = () => fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: JSON.stringify(body),
  });
  let res = await post();
  if (res.status === 400 && body.reasoning_effort) {
    const why = await res.text();
    if (!/reasoning/i.test(why)) throw new Error(`OpenAI error 400: ${why.slice(0, 300)}`);
    delete body.reasoning_effort;
    res = await post();
  }
  if (!res.ok) throw new Error(`OpenAI error ${res.status}: ${(await res.text()).slice(0, 300)}`);
  let text = '';
  for await (const line of lines(res)) {
    if (!line.startsWith('data:')) continue;
    const data = line.slice(5).trim();
    if (data === '[DONE]') break;
    const j = JSON.parse(data);
    if (j.error) throw new Error('OpenAI: ' + (j.error.message || JSON.stringify(j.error)));
    const t = j.choices?.[0]?.delta?.content || '';
    if (t) { text += t; onDelta && onDelta(t); }
  }
  return { text, model };
}

module.exports = { active, streamOllama, streamGemini, streamOpenAI };
