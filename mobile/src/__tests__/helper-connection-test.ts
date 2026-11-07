// The Bible Helper on a slow or unsteady line (engine/index.ts askServer): a dropped or silent connection is taken up
// again where it stopped, a restarted server writes the answer again, a slow first reply says the helper is being
// reached, and a line that never comes back keeps the words that came.
import { fetch as expoFetch } from 'expo/fetch';

import { ask, type HelperStep } from '@/engine';

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
const fetchMock = expoFetch as unknown as jest.Mock;

// old: a server from before answers could be taken up (it writes the whole answer again)
type Script = { chunks: string[]; end: 'close' | 'drop' | 'hang'; status?: number; replyAfter?: number; old?: boolean };
const ev = (o: object) => `data: ${JSON.stringify(o)}\n\n`;
const delta = (text: string) => ev({ type: 'delta', text });
const done = ev({ type: 'done', sources: [], engine: 'openai', next: ['And then?'] });

// one reply of the helper server, as expo/fetch gives it: its pieces, then closed, dropped, or silent
function reply(s: Script, signal?: AbortSignal) {
  let i = 0;
  const reader = {
    read: () =>
      new Promise<{ value?: Uint8Array; done: boolean }>((resolve, reject) => {
        const abort = () => reject(new Error('aborted'));
        if (signal?.aborted) return abort();
        if (i < s.chunks.length) return resolve({ value: new TextEncoder().encode(s.chunks[i++]), done: false });
        if (s.end === 'close') return resolve({ done: true });
        if (s.end === 'drop') return reject(new TypeError('Network connection was lost'));
        signal?.addEventListener('abort', abort);
      }),
    cancel: async () => undefined,
  };
  const res = { ok: (s.status ?? 200) < 400, status: s.status ?? 200, headers: new Headers(s.old ? {} : { 'X-Resumable': '1' }), body: { getReader: () => reader } };
  if (!s.replyAfter) return Promise.resolve(res);
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => resolve(res), s.replyAfter);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      reject(new Error('aborted'));
    });
  });
}
function serve(...scripts: Script[]) {
  const bodies: Record<string, unknown>[] = [];
  fetchMock.mockImplementation((_url: string, init: { body: string; signal?: AbortSignal }) => {
    bodies.push(JSON.parse(init.body));
    const s = scripts[Math.min(bodies.length - 1, scripts.length - 1)];
    return reply(s, init.signal);
  });
  return bodies;
}

beforeEach(() => {
  fetchMock.mockReset();
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

describe('the helper on a bad line', () => {
  test('a connection dropped in the middle is taken up where it stopped', async () => {
    const bodies = serve(
      { chunks: [ev({ type: 'status', step: 'write' }), delta('In the beginning '), delta('was the Word, ')], end: 'drop' },
      { chunks: [delta('and the Word was God.'), done], end: 'close' },
    );
    const seen: string[] = [];
    const p = ask({ question: 'John 1:1?', lang: 'en' }, (t) => seen.push(t));
    await jest.advanceTimersByTimeAsync(2000);
    const r = await p;
    expect(r.text).toBe('In the beginning was the Word, and the Word was God.');
    expect(r.cut).toBeUndefined();
    expect(r.next).toEqual(['And then?']);
    // the same question both times, the second taking up after the three events that came
    expect(bodies).toHaveLength(2);
    expect(bodies[0].id).toBe(bodies[1].id);
    expect(bodies[0].resume).toBe(0);
    expect(bodies[1].resume).toBe(3);
    expect(seen[seen.length - 1]).toBe(r.text);
  });

  test('a connection gone silent is given up after 30 s and taken up', async () => {
    const bodies = serve({ chunks: [delta('Blessed are the poor in spirit, ')], end: 'hang' }, { chunks: [delta('for theirs is the kingdom of heaven.'), done], end: 'close' });
    const p = ask({ question: 'Matthew 5:3?', lang: 'en' });
    await jest.advanceTimersByTimeAsync(29000);
    expect(bodies).toHaveLength(1);
    await jest.advanceTimersByTimeAsync(3000);
    const r = await p;
    expect(bodies).toHaveLength(2);
    expect(bodies[1].resume).toBe(1);
    expect(r.text).toBe('Blessed are the poor in spirit, for theirs is the kingdom of heaven.');
  });

  test('a server that no longer has the answer writes it again from the start', async () => {
    serve({ chunks: [delta('half an ans')], end: 'drop' }, { chunks: [ev({ type: 'restart' }), delta('The whole answer.'), done], end: 'close' });
    const p = ask({ question: 'Restart?', lang: 'en' });
    await jest.advanceTimersByTimeAsync(2000);
    expect((await p).text).toBe('The whole answer.');
  });

  test('an older server that writes the answer again is not added to the words already here', async () => {
    serve({ chunks: [delta('First half, ')], end: 'drop', old: true }, { chunks: [delta('First half, second half.'), done], end: 'close', old: true });
    const p = ask({ question: 'Old server?', lang: 'en' });
    await jest.advanceTimersByTimeAsync(2000);
    expect((await p).text).toBe('First half, second half.');
  });

  test('a slow first reply (a server waking) says the helper is being reached', async () => {
    serve({ chunks: [ev({ type: 'status', step: 'search' }), delta('Awake now.'), done], end: 'close', replyAfter: 20000 });
    const steps: HelperStep[] = [];
    const p = ask({ question: 'Hello?', lang: 'en', onStatus: (s) => steps.push(s) });
    await jest.advanceTimersByTimeAsync(4000);
    expect(steps).toEqual(['wake']);
    await jest.advanceTimersByTimeAsync(17000);
    expect((await p).text).toBe('Awake now.');
    expect(steps).toEqual(['wake', 'search']);
  });

  test('a line that never comes back keeps the words that came', async () => {
    const bodies = serve({ chunks: [delta('The Lord is my shepherd; ')], end: 'drop' }, { chunks: [], end: 'drop' });
    const p = ask({ question: 'Psalm 23?', lang: 'en' });
    await jest.advanceTimersByTimeAsync(30000);
    const r = await p;
    expect(r.text).toBe('The Lord is my shepherd;');
    expect(r.cut).toBe(true);
    // the first try and five more
    expect(bodies).toHaveLength(6);
  });

  test('the reader stopping it stops the tries', async () => {
    const bodies = serve({ chunks: [delta('Words ')], end: 'drop' });
    const ctrl = new AbortController();
    const p = ask({ question: 'Stop?', lang: 'en', signal: ctrl.signal });
    await jest.advanceTimersByTimeAsync(10);
    ctrl.abort();
    await jest.advanceTimersByTimeAsync(30000);
    expect((await p).engine).toBe('stopped');
    expect(bodies.length).toBeLessThanOrEqual(2);
  });
});
