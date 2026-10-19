// Optional AI engines for the Bible Helper. The helper works without any of them (built-in answers
// from the stored explanations); an engine only rewrites those same explanations into a fuller answer.
//   ollama    - a model running on this computer (free forever, works offline): https://ollama.com
//   gemini    - Google AI Studio free-tier key (GEMINI_API_KEY): https://aistudio.google.com/apikey
//   anthropic - Claude (ANTHROPIC_API_KEY), paid
// Choose with AI_PROVIDER=ollama|gemini|anthropic|builtin, or leave it unset: then a Gemini key is used
// if present, then a Claude key, otherwise the built-in answers.

const OLLAMA_URL = (process.env.OLLAMA_URL || 'http://localhost:11434').replace(/\/$/, '');
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-flash-latest';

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
  const want = (process.env.AI_PROVIDER || '').toLowerCase();
  const tryOllama = async () => {
    const models = await ollamaModels();
    if (!models || !models.length) return null;
    const model = process.env.OLLAMA_MODEL && models.some(m => m.startsWith(process.env.OLLAMA_MODEL)) ? process.env.OLLAMA_MODEL : models[0];
    return { id: 'ollama', label: `Ollama · ${model} (on this computer)`, model };
  };
  const gemini = process.env.GEMINI_API_KEY ? { id: 'gemini', label: `Google Gemini · ${GEMINI_MODEL}`, model: GEMINI_MODEL } : null;
  const anthropic = (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) ? { id: 'anthropic', label: 'Claude', model: process.env.CLAUDE_MODEL || 'claude-opus-5-5' } : null;
  if (want === 'builtin') return { id: 'builtin', label: 'Built-in' };
  if (want === 'ollama') return (await tryOllama()) || { id: 'builtin', label: 'Built-in' };
  if (want === 'gemini') return gemini || { id: 'builtin', label: 'Built-in' };
  if (want === 'anthropic') return anthropic || { id: 'builtin', label: 'Built-in' };
  // Automatic choice: a free Gemini key, then Claude, else built-in answers. A local Ollama model is
  // used only when AI_PROVIDER=ollama is set, because on a computer without a strong graphics card
  // it can take many minutes per answer.
  return gemini || anthropic || { id: 'builtin', label: 'Built-in' };
}

// Read a streamed HTTP body line by line.
async function* lines(res) {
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

module.exports = { active, streamOllama, streamGemini };
