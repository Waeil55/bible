// The data files (lib/api.ts) on a phone: whatever the phone has opens at once, even when the network would take long;
// a file that can change is fetched again behind it, for next time; a file never read comes from the network.
const mockDisk = new Map<string, string>();
jest.mock('expo-file-system', () => {
  class Directory {
    exists = true;
    create() {}
    list() { return []; }
    delete() {}
  }
  class File {
    name: string;
    constructor(_d: unknown, name: string) { this.name = name; }
    get exists() { return mockDisk.has(this.name); }
    get size() { return (mockDisk.get(this.name) || '').length; }
    create() {}
    async text() { return mockDisk.get(this.name) || ''; }
    async write(s: string) { mockDisk.set(this.name, s); }
  }
  return { Directory, File, Paths: { document: '/doc' } };
});

const fileName = (rel: string) => encodeURIComponent(rel).replace(/%/g, '_') + '.json';
const answers = new Map<string, { body: string; delay?: number }>();
const asked: string[] = [];

beforeEach(() => {
  jest.resetModules();
  mockDisk.clear();
  answers.clear();
  asked.length = 0;
  globalThis.fetch = jest.fn((url: string) => {
    asked.push(url);
    const rel = url.replace(/^.*\/api\//, '');
    const a = answers.get(rel);
    if (!a) return Promise.reject(new TypeError('Network request failed'));
    const res = { ok: true, status: 200, text: () => Promise.resolve(a.body) };
    return new Promise((resolve) => setTimeout(() => resolve(res), a.delay || 0));
  }) as unknown as typeof fetch;
});

// a fresh copy of lib/api.ts each test (its in-memory copies start empty)
// eslint-disable-next-line @typescript-eslint/no-require-imports
const api = () => require('@/lib/api') as typeof import('@/lib/api');

test('a file the phone has opens at once, even when the network is slow', async () => {
  mockDisk.set(fileName('books.json'), '"kept books"');
  answers.set('books.json', { body: '"new books"', delay: 60000 });
  jest.useFakeTimers();
  const p = api().getJSON('books.json');
  await jest.advanceTimersByTimeAsync(10);
  await expect(p).resolves.toBe('kept books');
  jest.useRealTimers();
});

test('a file that can change is fetched again behind it, and the new one is there the next time', async () => {
  mockDisk.set(fileName('books.json'), '"kept books"');
  answers.set('books.json', { body: '"new books"' });
  const { getJSON } = api();
  expect(await getJSON('books.json')).toBe('kept books');
  await new Promise((r) => setTimeout(r, 5));
  expect(mockDisk.get(fileName('books.json'))).toBe('"new books"');
  expect(await getJSON('books.json')).toBe('new books');
});

test('a chapter the phone has is not asked for again; one it does not have comes from the network and is kept', async () => {
  mockDisk.set(fileName('chapter/Gen/1.json'), '{"n":1}');
  answers.set('chapter/Gen/2.json', { body: '{"n":2}' });
  const { getJSON } = api();
  expect(await getJSON('chapter/Gen/1.json')).toEqual({ n: 1 });
  expect(await getJSON('chapter/Gen/2.json')).toEqual({ n: 2 });
  expect(asked.map((u) => u.replace(/^.*\/api\//, ''))).toEqual(['chapter/Gen/2.json']);
  await new Promise((r) => setTimeout(r, 5));
  expect(mockDisk.get(fileName('chapter/Gen/2.json'))).toBe('{"n":2}');
});

test('no connection and nothing kept: an error the page can show, with Retry', async () => {
  await expect(api().getJSON('chapter/Gen/3.json')).rejects.toThrow('Network request failed');
});
