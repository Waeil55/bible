// Reads the website's data files and keeps every file it has read on the phone, so whatever was opened once
// opens again with no connection. Whatever the phone has opens at once; files that can change (the readings index,
// catalogs) are fetched again behind it when a connection is there, for the next time.
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { CONFIG } from './config';

const MEM_LIMIT = 200;
const mem = new Map<string, Promise<unknown>>();
const canStore = Platform.OS !== 'web';

let dir: Directory | null = null;
function cacheDir(): Directory | null {
  if (!canStore) return null;
  if (!dir) {
    dir = new Directory(Paths.document, 'api-cache');
    try {
      if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
    } catch {
      dir = null;
    }
  }
  return dir;
}

const fileName = (rel: string): string => encodeURIComponent(rel).replace(/%/g, '_') + '.json';

async function readStored<T>(rel: string): Promise<T | null> {
  const d = cacheDir();
  if (!d) return null;
  try {
    const f = new File(d, fileName(rel));
    if (!f.exists) return null;
    return JSON.parse(await f.text()) as T;
  } catch {
    return null;
  }
}

async function writeStored(rel: string, text: string): Promise<void> {
  const d = cacheDir();
  if (!d) return;
  try {
    const f = new File(d, fileName(rel));
    if (!f.exists) f.create({ overwrite: true });
    await f.write(text);
  } catch {
    // storage full or not writable: the file is simply fetched again next time
  }
}

/** Files whose content can change between visits: read from the network first. */
const changes = (rel: string) => /(^|\/)(index|catalog|meta|config|bibles|books)\.json$|^media\//.test(rel);

async function fetchText(url: string, timeoutMs = 20000): Promise<string> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status });
    return await r.text();
  } finally {
    clearTimeout(t);
  }
}

/** A file that can change, fetched again and kept, so the next time it is asked for it is the new one. */
const refreshing = new Set<string>();
async function refresh<T>(rel: string): Promise<void> {
  if (refreshing.has(rel)) return;
  refreshing.add(rel);
  try {
    const text = await fetchText(CONFIG.apiBase + rel);
    const value = JSON.parse(text) as T;
    await writeStored(rel, text);
    mem.set(rel, Promise.resolve(value));
  } catch {
    // no connection: what is kept stays
  } finally {
    refreshing.delete(rel);
  }
}

/** One data file (path relative to the API base, e.g. "chapter/Gen/1.json"), or null when it does not exist. */
export function getJSON<T>(rel: string): Promise<T | null> {
  const hit = mem.get(rel);
  if (hit) {
    mem.delete(rel);
    mem.set(rel, hit);
    return hit as Promise<T | null>;
  }
  const p = (async (): Promise<T | null> => {
    const stored = await readStored<T>(rel);
    if (stored !== null) {
      // what the phone has opens at once: a weak connection never holds a page for a file it already has. A file that
      // can change is fetched again behind it, for the next time it is asked for.
      if (changes(rel)) void refresh<T>(rel);
      return stored;
    }
    try {
      const text = await fetchText(CONFIG.apiBase + rel);
      const value = JSON.parse(text) as T;
      void writeStored(rel, text);
      return value;
    } catch (e) {
      const status = (e as { status?: number }).status;
      if (status === 404) return null;
      throw e;
    }
  })();
  mem.set(rel, p);
  p.then(
    (v) => {
      if (v === null) mem.delete(rel);
    },
    () => mem.delete(rel),
  );
  if (mem.size > MEM_LIMIT) {
    const first = mem.keys().next().value;
    if (first !== undefined) mem.delete(first);
  }
  return p;
}

export const enc = encodeURIComponent;

/** How much the offline copy takes, in bytes (0 on the web). */
export function storedBytes(): number {
  const d = cacheDir();
  if (!d) return 0;
  try {
    return d.list().reduce((sum, x) => sum + (x instanceof File ? x.size : 0), 0);
  } catch {
    return 0;
  }
}

export function clearStored(): void {
  mem.clear();
  const d = cacheDir();
  if (!d) return;
  try {
    d.delete();
  } catch {
    /* already gone */
  }
  dir = null;
}

/** Whether a file is kept on this phone (always false on the web). */
export function isStored(rel: string): boolean {
  const d = cacheDir();
  if (!d) return false;
  try {
    return new File(d, fileName(rel)).exists;
  } catch {
    return false;
  }
}

/** Removes these files from the phone (a pack the reader no longer wants kept). */
export function removeStored(rels: string[]): void {
  const d = cacheDir();
  for (const rel of rels) {
    mem.delete(rel);
    if (!d) continue;
    try {
      const f = new File(d, fileName(rel));
      if (f.exists) f.delete();
    } catch {
      /* already gone */
    }
  }
}

/** Keeps one file on the phone without reading it into memory (a whole pack can be hundreds of megabytes). */
async function storeOnly(rel: string): Promise<boolean> {
  if (isStored(rel)) return true;
  try {
    const text = await fetchText(CONFIG.apiBase + rel, 60000);
    await writeStored(rel, text);
    return true;
  } catch (e) {
    // a file that does not exist (e.g. a chapter no pastor explains) counts as done
    return (e as { status?: number }).status === 404;
  }
}

/**
 * Downloads files ahead of time so they open offline, four at a time, skipping what is already kept.
 * Calls onProgress(done, total); stops early when shouldStop() says so. Returns how many are kept.
 */
export async function prefetch(rels: string[], onProgress?: (done: number, total: number) => void, shouldStop?: () => boolean): Promise<number> {
  let done = 0;
  let ok = 0;
  const queue = [...rels];
  const worker = async () => {
    while (queue.length && !shouldStop?.()) {
      const rel = queue.shift() as string;
      if (await storeOnly(rel)) ok++;
      done++;
      onProgress?.(done, rels.length);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return ok;
}
