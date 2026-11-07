"""Exact word timings for the app's human Bible recordings, measured offline once and kept in data/timings.

For every Arabic (St-Takla, one file per chapter) and English (LibriVox, often several chapters per file) recording in
data/audio.json, this downloads the file once, recognises its words with Whisper (faster-whisper, CPU int8), matches
them to the words the app shows for each verse, and writes data/timings/bible/<lang>/<Book.chapter>.json in the format
the app already reads (lib/pages.js getTiming):
  { start, end, starts: [verse start], wd: [[time of each word of the verse]], ph: null, url, method: 'align-1', q }
A word's index is its index in the verse text split at whitespace (public/pages.js phrasesOf). Words the recogniser
missed are placed between their matched neighbours by their length; a chapter whose words mostly did not match (q
below --min-q) keeps the timing it had. Resumable: a chapter already timed with method align-1 for the same recording
is skipped, and each recording's recognised words are kept in the cache, so re-running only re-matches them.

  python tools/timings/align.py [--lang ar|en] [--books Matt,Ps] [--limit N] [--force] [--rematch]

The recordings are fetched one at a time with a pause between them (the same files the app plays), and deleted from the
cache once their words are kept (--keep-audio keeps them). Cache: %LOCALAPPDATA%/agape-timings/cache (AGAPE_TIMINGS_CACHE).
"""
import argparse
import difflib
import hashlib
import json
import os
import re
import subprocess
import sys
import threading
import time
import types
import urllib.request
from bisect import bisect_left

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'data', 'timings', 'bible')
CACHE = os.environ.get('AGAPE_TIMINGS_CACHE') or os.path.join(os.environ.get('LOCALAPPDATA', os.path.expanduser('~')), 'agape-timings', 'cache')
METHOD = 'align-1'
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36'
# what is timed first: the Gospels, the Psalms, the rest of the New Testament, the Old Testament, the deuterocanon
GOSPELS = ['Matt', 'Mark', 'Luke', 'John']
DEUTERO = ['Tob', 'Jdt', 'Wis', 'Sir', 'Bar', '1Macc', '2Macc']


def log(msg):
    line = time.strftime('%Y-%m-%d %H:%M:%S ') + msg
    print(line, flush=True)
    with open(os.path.join(CACHE, 'align.log'), 'a', encoding='utf8') as f:
        f.write(line + '\n')


# ---------- words: the same spelling for the text and for what was heard ----------
AR_MARKS = re.compile('[ؐ-ًؚ-ٰٟۖ-ۭـ]')  # diacritics and tatweel
AR_SAME = str.maketrans({'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ى': 'ي', 'ة': 'ه', 'ؤ': 'و', 'ئ': 'ي'})
LETTERS = re.compile(r'[^\W_]', re.U)


def norm(word, lang):
    if lang == 'ar':
        w = AR_MARKS.sub('', word).translate(AR_SAME)
        return ''.join(ch for ch in w if 'ء' <= ch <= 'ي')
    return re.sub(r'[^a-z0-9]', '', word.lower())


def letters(word):  # public/pages.js letters(): what a word weighs
    return len(LETTERS.findall(word))


def sim(a, b):
    if a == b:
        return 1.0
    if not a or not b or abs(len(a) - len(b)) > max(len(a), len(b)) * 0.6:
        return 0.0
    return difflib.SequenceMatcher(None, a, b, autojunk=False).ratio()


# ---------- the recordings ----------
def recordings():
    out = subprocess.run(['node', os.path.join(ROOT, 'tools', 'timings', 'export.js')], capture_output=True, cwd=ROOT, check=True).stdout
    return json.loads(out.decode('utf8'))


def rank(rec):
    book = rec['chapters'][0]['book']
    if book in GOSPELS:
        r = 0
    elif book == 'Ps':
        r = 1
    elif book in DEUTERO:
        r = 4
    else:
        r = 2 if rec['chapters'][0].get('nt') else 3
    return r


def key_of(url):
    return hashlib.sha1(url.encode('utf8')).hexdigest()[:16]


def timing_path(lang, cid):
    return os.path.join(OUT, lang, cid + '.json')


def done(rec):
    for ch in rec['chapters']:
        p = timing_path(rec['lang'], ch['id'])
        try:
            with open(p, encoding='utf8') as f:
                t = json.load(f)
            if t.get('method') != METHOD or t.get('url') != rec['url']:
                return False
        except (OSError, ValueError):
            return False
    return True


last_fetch = [0.0]


def download(url, dest):
    if os.path.exists(dest):
        return dest
    wait = 1.5 - (time.time() - last_fetch[0])
    if wait > 0:
        time.sleep(wait)
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=120) as r, open(dest + '.part', 'wb') as f:
                while True:
                    b = r.read(1 << 16)
                    if not b:
                        break
                    f.write(b)
            os.replace(dest + '.part', dest)
            last_fetch[0] = time.time()
            return dest
        except Exception as e:  # network trouble: try again a little later
            log(f'  download failed ({e}); retry {attempt + 1}')
            time.sleep(10 * (attempt + 1))
    raise RuntimeError('download failed: ' + url)


def decode(path):
    import imageio_ffmpeg
    import numpy as np
    raw = subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-v', 'error', '-i', path, '-f', 's16le', '-ac', '1', '-ar', '16000', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768


# ---------- recognising (once per recording; the words are kept) ----------
_models = {}


def model(name, threads):
    if name not in _models:
        sys.modules.setdefault('av', types.ModuleType('av'))  # faster-whisper imports PyAV; audio is decoded with ffmpeg instead
        from faster_whisper import WhisperModel
        _models[name] = WhisperModel(name, device='cpu', compute_type='int8', cpu_threads=threads)
    return _models[name]


def pieces(audio, every=300.0):
    """Cut points about every 5 minutes, each at the quietest moment near it (a long file at once needs gigabytes)."""
    import numpy as np
    sr, F = 16000, 320  # 20 ms steps
    n = len(audio) // F
    if len(audio) <= sr * every * 1.3:
        return [(0, len(audio))]
    e = np.sqrt((audio[:n * F].reshape(n, F) ** 2).mean(axis=1))
    e = np.convolve(e, np.ones(15) / 15, mode='same')  # 0.3 s
    cuts, at = [0], every
    while at * sr < len(audio) - sr * every * 0.3:
        lo, hi = int((at - 15) / 0.02), min(n, int((at + 15) / 0.02))
        cuts.append(int(lo + np.argmin(e[lo:hi])) * F)
        at = cuts[-1] / sr + every
    cuts.append(len(audio))
    return list(zip(cuts, cuts[1:]))


def speech_runs(audio):
    """The stretches of the recording where the voice is heard ([start, end] seconds), from its loudness in 20 ms steps."""
    import numpy as np
    F = 320
    n = len(audio) // F
    if not n:
        return []
    e = np.sqrt((audio[:n * F].reshape(n, F) ** 2).mean(axis=1))
    e = np.convolve(e, np.ones(3) / 3, mode='same')
    q = np.quantile(e, [0.08, 0.65])
    loud = e > q[0] + 0.22 * (q[1] - q[0])  # as public/pages.js pausesOf
    runs, st = [], None
    for i, v in enumerate(loud):
        if v and st is None:
            st = i
        elif not v and st is not None:
            runs.append([st, i]); st = None
    if st is not None:
        runs.append([st, n])
    merged = []
    for a, b in runs:  # a dip shorter than 0.1 s is inside a word
        if merged and a - merged[-1][1] < 5:
            merged[-1][1] = b
        else:
            merged.append([a, b])
    return [[round(a * 0.02, 2), round(b * 0.02, 2)] for a, b in merged]


def voiced_in(speech, a, b):
    return sum(max(0.0, min(b, e) - max(a, s)) for s, e in speech if e > a and s < b)


LOOP = re.compile(r'(.{1,4}?)\1{5,}')


def looping(word):  # the recogniser stuck repeating a sound ("ههههه…" for "هه هه"), swallowing the seconds after it
    return len(word) > 25 or bool(LOOP.search(word))


def recognise(audio, lang, name, threads, speech):
    m = model(name, threads)
    language = None if name.endswith('.en') else lang

    def words_of(a, b, vad):
        segs, _ = m.transcribe(audio[a:b], language=language, word_timestamps=True, beam_size=1, temperature=0.0,
                               condition_on_previous_text=False, vad_filter=vad, vad_parameters={'min_silence_duration_ms': 400},
                               no_repeat_ngram_size=0 if vad else 4)
        t0 = a / 16000
        return [[round(t0 + w.start, 2), round(t0 + w.end, 2), w.word.strip(), round(w.probability, 2)]
                for s in segs for w in s.words if not looping(w.word.strip())]

    out = []
    for a, b in pieces(audio):
        out += words_of(a, b, True)
    # the recogniser sometimes skips a stretch of speech: each stretch with voice but no words is heard again on its own
    dur = len(audio) / 16000
    out.sort(key=lambda w: w[0])
    gaps, last = [], 0.0
    for w in out + [[dur, dur]]:
        if w[0] - last > 2.0 and voiced_in(speech, last, w[0]) >= 1.5:
            g = last
            while g < w[0] - 0.5:  # at most 28 s at a time
                gaps.append((g, min(w[0], g + 28)))
                g += 28
        last = max(last, w[1])
    added = 0
    for g0, g1 in gaps:
        got = [w for w in words_of(max(0, int((g0 - 0.2) * 16000)), min(len(audio), int((g1 + 0.2) * 16000)), False)
               if g0 - 0.05 <= w[0] < g1]
        out += got
        added += len(got)
    out.sort(key=lambda w: w[0])
    if gaps:
        log(f'  heard again {len(gaps)} skipped stretches: {added} more words')
    return out


# ---------- matching the text's words to the heard words ----------
def gap_pairs(tn, hn, i0, i1, j0, j1, lang):
    """Best monotonic matching of text words [i0,i1) to heard words [j0,j1) by spelling similarity."""
    n, k = i1 - i0, j1 - j0
    if n <= 0 or k <= 0 or n * k > 250000:
        return []
    floor = 0.6 if lang == 'ar' else 0.67
    S = [[0.0] * (k + 1) for _ in range(n + 1)]
    B = [[0] * (k + 1) for _ in range(n + 1)]  # 1 pair, 2 skip text, 3 skip heard
    for a in range(1, n + 1):
        ta = tn[i0 + a - 1]
        Sa, Sp, Ba = S[a], S[a - 1], B[a]
        for b in range(1, k + 1):
            best, how = Sp[b], 2
            if Sa[b - 1] > best:
                best, how = Sa[b - 1], 3
            if ta:
                s = sim(ta, hn[j0 + b - 1])
                if s >= floor and Sp[b - 1] + s > best:
                    best, how = Sp[b - 1] + s, 1
            Sa[b], Ba[b] = best, how
    out, a, b = [], n, k
    while a > 0 and b > 0:
        how = B[a][b]
        if how == 1:
            out.append((i0 + a - 1, j0 + b - 1))
            a, b = a - 1, b - 1
        elif how == 2:
            a -= 1
        else:
            b -= 1
    return out[::-1]


def match(tn, hn, lang):
    """Pairs (text word, heard word): exact runs first, then the gaps between them by similarity."""
    sm = difflib.SequenceMatcher(None, tn, hn, autojunk=len(tn) > 400)
    anchors = []
    for blk in sm.get_matching_blocks():
        if blk.size == 0:
            continue
        # a lone common word matched far from its place is not trusted; runs and long words are
        if blk.size >= 2 or len(tn[blk.a]) >= 5:
            anchors += [(blk.a + d, blk.b + d) for d in range(blk.size) if tn[blk.a + d]]
    pairs = []
    pi, pj = 0, 0
    for a, b in anchors + [(len(tn), len(hn))]:
        if a < pi or b < pj:
            continue
        pairs += gap_pairs(tn, hn, pi, a, pj, b, lang)
        if a < len(tn):
            pairs.append((a, b))
        pi, pj = a + 1, b + 1
    return pairs


def longest_in_time(pairs, heard):
    """Keep the largest set of pairs whose heard times go forward (a stray match far away is dropped)."""
    times = [heard[j][0] for _, j in pairs]
    tails, idx, prev = [], [], [-1] * len(pairs)
    for p, t in enumerate(times):
        k = bisect_left(tails, t)
        if k == len(tails):
            tails.append(t); idx.append(p)
        else:
            tails[k] = t; idx[k] = p
        prev[p] = idx[k - 1] if k else -1
    out, p = [], idx[-1] if idx else -1
    while p >= 0:
        out.append(pairs[p]); p = prev[p]
    return out[::-1]


def drop_strays(pairs, flat, heard):
    """Drop a few matches that stand apart from the rest (e.g. LibriVox's "Book of Tobit" announcement taken for the
    first verse's "The book of"): matches go in groups wherever reading them that far apart would be far too slow."""
    if len(pairs) < 10:
        return pairs
    cum = [0.0]
    for f in flat:
        cum.append(cum[-1] + f['ch'] + 1.5)
    steps = [(heard[j2][0] - heard[j1][0], cum[i2] - cum[i1]) for (i1, j1), (i2, j2) in zip(pairs, pairs[1:])]
    rates = sorted(t / c for t, c in steps if t > 0 and c > 0)
    rate = rates[len(rates) // 2]
    groups = [[pairs[0]]]
    for p, (t, c) in zip(pairs[1:], steps):
        if t > 4 * c * rate + 3:
            groups.append([])
        groups[-1].append(p)
    out = []
    for n, g in enumerate(groups):
        near = [len(groups[m]) for m in (n - 1, n + 1) if 0 <= m < len(groups)]
        if len(g) < 5 and near and max(near) >= 20:
            continue
        out += g
    return out


def place_words(flat, pairs, heard, speech=None):
    """Every text word's time: matched ones from the recognition; the others between them by their length."""
    N = len(flat)
    time_ = [None] * N
    end_ = [None] * N
    for i, j in pairs:
        time_[i], end_[i] = heard[j][0], heard[j][1]
    cum = [0.0]
    for f in flat:
        cum.append(cum[-1] + f['ch'] + 1.5)
    idx = [i for i in range(N) if time_[i] is not None]
    # drop matches that would mean impossibly fast reading (more than 45 letters a second) from the one before
    kept = []
    for i in idx:
        if kept and (cum[i] - cum[kept[-1]]) / max(0.02, time_[i] - time_[kept[-1]]) > 45 and cum[i] - cum[kept[-1]] > 12:
            time_[i] = end_[i] = None
            continue
        kept.append(i)
    idx = kept
    if len(idx) < 4:
        return None, None
    span = cum[idx[-1]] - cum[idx[0]]
    rate = min(0.15, max(0.03, (time_[idx[-1]] - time_[idx[0]]) / span)) if span > 0 else 0.07  # seconds per letter
    for a, b in zip(idx, idx[1:]):
        if b == a + 1:
            continue
        T = time_[b] - time_[a]
        need = (cum[b] - cum[a]) * rate
        if T > need * 1.3 + 0.6:
            # a pause in between (most often between verses): the words of a's verse follow a at the reading pace,
            # the rest lead up to b
            for i in range(a + 1, b):
                if flat[i]['k'] == flat[a]['k']:
                    time_[i] = time_[a] + (cum[i] - cum[a]) * rate
                else:
                    time_[i] = time_[b] - (cum[b] - cum[i]) * rate
            for i in range(a + 1, b):  # never before the word before it
                time_[i] = max(time_[i], time_[i - 1] + 0.01)
        else:
            for i in range(a + 1, b):
                time_[i] = time_[a] + T * (cum[i] - cum[a]) / (cum[b] - cum[a])
    for i in range(idx[0] - 1, -1, -1):
        time_[i] = time_[idx[0]] - (cum[idx[0]] - cum[i]) * rate
    for i in range(idx[-1] + 1, N):
        time_[i] = time_[idx[-1]] + (cum[i] - cum[idx[-1]]) * rate
    # a word placed by its length (not heard) that falls in a silence is said when the voice comes back
    if speech:
        ons = [s for s, _ in speech]
        heard_i = set(idx)
        for i in range(N):
            if i in heard_i:
                continue
            k = bisect_left(ons, time_[i] + 0.001) - 1
            if k >= 0 and speech[k][1] > time_[i]:
                continue
            nt = time_[i + 1] if i + 1 < N else float('inf')
            if k + 1 < len(ons):
                time_[i] = max(time_[i], min(ons[k + 1], nt - 0.12))
    last = idx[-1]
    tail =(end_[last] if end_[last] is not None else time_[last] + flat[last]['ch'] * rate) + (cum[N] - cum[last + 1]) * rate
    return time_, tail


def align_recording(rec, heard, dur, min_q, speech=None):
    lang = rec['lang']
    flat = []  # every word of every chapter in the recording: chapter c, verse v, word i, normalised n, letters ch
    for c, ch in enumerate(rec['chapters']):
        for v, text in enumerate(ch['texts']):
            for i, w in enumerate(text.split()):
                flat.append({'c': c, 'v': v, 'i': i, 'k': (c, v), 'n': norm(w, lang), 'ch': letters(w)})
    hw = []
    for h in heard:  # a heard "word" may hold a space
        parts = h[2].split() or ['']
        for p in parts:
            hw.append([h[0], h[1], p])
    # the recogniser often starts the first word after a pause where the pause starts (even ends it there): a word that
    # starts in silence starts where the voice comes back (before the next word); without the recording's stretches of
    # speech, a word much longer than its letters need (at this reader's own pace) starts that much later
    if speech:
        ons = [s for s, _ in speech]
        for n, h in enumerate(hw):
            k = bisect_left(ons, h[0] + 0.001) - 1
            if k >= 0 and speech[k][1] > h[0] + 0.15:
                # inside speech (not just the fading end of the word before), unless the word is mostly silence
                heard_len = max(0.01, h[1] - h[0])
                voiced = sum(max(0.0, min(h[1], e) - max(h[0], s)) for s, e in speech[k:k + 4])
                if voiced / heard_len >= 0.25 or heard_len - voiced < 0.3:
                    continue
            nxt = hw[n + 1][0] if n + 1 < len(hw) else dur
            if k + 1 < len(ons) and ons[k + 1] <= nxt - 0.02:
                h[0] = ons[k + 1]
                h[1] = max(h[1], h[0] + 0.1)
    else:
        per = sorted((h[1] - h[0]) / (letters(h[2]) + 1) for h in hw if h[1] > h[0])
        pace = per[len(per) // 2] if per else 0.07
        for h in hw:
            need = max(0.25, 1.4 * pace * (letters(h[2]) + 1))
            if h[1] - h[0] > need:
                h[0] = round(h[1] - need, 2)
    hn = [norm(h[2], lang) for h in hw]
    tn = [f['n'] for f in flat]
    pairs = drop_strays(longest_in_time(match(tn, hn, lang), hw), flat, hw)
    results = {}
    for c, ch in enumerate(rec['chapters']):
        lo = next((i for i, f in enumerate(flat) if f['c'] == c), None)
        if lo is None:
            continue
        hi = lo
        while hi < len(flat) and flat[hi]['c'] == c:
            hi += 1
        sub = flat[lo:hi]
        mine = [(i - lo, j) for i, j in pairs if lo <= i < hi]
        matchable = sum(1 for f in sub if f['n'])
        q = len(mine) / max(1, matchable)
        times, tail = place_words(sub, mine, hw, speech)
        if times is None or q < min_q:
            results[ch['id']] = {'skip': f'q={q:.2f}'}
            continue
        wd = [[None] * len(t.split()) for t in ch['texts']]
        for f, t in zip(sub, times):
            wd[f['v']][f['i']] = round(max(0.0, t), 2)
        starts = []
        for v, lst in enumerate(wd):
            s = lst[0] if lst else None
            starts.append(s if s is not None else (starts[-1] if starts else round(max(0.0, times[0]), 2)))
        for v in range(1, len(starts)):
            starts[v] = max(starts[v], starts[v - 1])
        for lst in wd:  # every word not before the one before it
            for i in range(1, len(lst)):
                lst[i] = max(lst[i], lst[i - 1])
        results[ch['id']] = {'starts': starts, 'wd': wd, 'end': tail, 'q': round(q, 2)}
    # each chapter's start and end: a little before its first word, a little after its last (never into the next one)
    ids = [ch['id'] for ch in rec['chapters']]
    for n, cid in enumerate(ids):
        r = results.get(cid)
        if not r or 'skip' in r:
            continue
        prev = results.get(ids[n - 1]) if n else None
        nxt = results.get(ids[n + 1]) if n + 1 < len(ids) else None
        start = max(0.0, r['starts'][0] - 0.3)
        if prev and 'end' in prev:
            start = max(start, min(prev['end'], r['starts'][0]))
        end = r['end'] + 0.45
        if nxt and 'starts' in nxt:
            end = min(end, nxt['starts'][0] - 0.05)
        r['start'], r['end'] = round(start, 2), round(min(end, dur) if dur else end, 2)
    return results


def write(rec, results):
    os.makedirs(os.path.join(OUT, rec['lang']), exist_ok=True)
    for cid, r in results.items():
        if 'skip' in r:
            continue
        t = {'start': r['start'], 'end': r['end'], 'starts': r['starts'], 'ph': None, 'wd': r['wd'], 'url': rec['url'],
             'method': METHOD, 'q': r['q'], 'saved': int(time.time() * 1000)}
        with open(timing_path(rec['lang'], cid), 'w', encoding='utf8') as f:
            json.dump(t, f, ensure_ascii=False, separators=(',', ':'))


def old_starts(lang, cid):
    try:
        with open(timing_path(lang, cid), encoding='utf8') as f:
            t = json.load(f)
        return t.get('starts'), t.get('method')
    except (OSError, ValueError):
        return None, None


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--lang', choices=['ar', 'en'])
    ap.add_argument('--books', help='comma-separated book ids (Matt,John,Ps)')
    ap.add_argument('--limit', type=int, default=0, help='stop after this many recordings')
    ap.add_argument('--force', action='store_true', help='time again chapters already timed')
    ap.add_argument('--rematch', action='store_true', help='only re-match recordings whose words are kept (no recognition)')
    ap.add_argument('--model-ar', default='base')
    ap.add_argument('--model-en', default='base.en')
    ap.add_argument('--threads', type=int, default=4)
    ap.add_argument('--min-q', type=float, default=0.45, help='least share of a chapter\'s words recognised to keep its timing')
    ap.add_argument('--keep-audio', action='store_true')
    a = ap.parse_args()
    os.makedirs(os.path.join(CACHE, 'audio'), exist_ok=True)
    os.makedirs(os.path.join(CACHE, 'words'), exist_ok=True)

    books = json.load(open(os.path.join(ROOT, 'data', 'books.json'), encoding='utf8'))
    order = {b['id']: n for n, b in enumerate(books)}
    nt = {b['id'] for b in books if b.get('testament') == 'NT'}
    recs = recordings()
    for r in recs:
        r['chapters'][0]['nt'] = r['chapters'][0]['book'] in nt
    if a.lang:
        recs = [r for r in recs if r['lang'] == a.lang]
    if a.books:
        want = set(a.books.split(','))
        recs = [r for r in recs if any(c['book'] in want for c in r['chapters'])]
    first_ch = lambda r: int(r['chapters'][0]['id'].split('.')[1])
    recs.sort(key=lambda r: (rank(r), order.get(r['chapters'][0]['book'], 999), r['lang'] != 'ar', first_ch(r)))
    todo = [r for r in recs if a.force or not done(r)]
    log(f'{len(recs)} recordings, {len(todo)} to time ({sum(len(r["chapters"]) for r in todo)} chapters)')

    def words_file(r):
        name = a.model_ar if r['lang'] == 'ar' else a.model_en
        return os.path.join(CACHE, 'words', f'{key_of(r["url"])}.{name}.json')

    def audio_file(r):
        ext = os.path.splitext(r['url'].split('?')[0])[1] or '.audio'
        return os.path.join(CACHE, 'audio', key_of(r['url']) + ext)

    # the next recording downloads while this one is recognised
    pending = {}

    def fetch_ahead(r):
        if a.rematch or (os.path.exists(words_file(r)) and '"speech"' in open(words_file(r), encoding='utf8').read()):
            return
        th = threading.Thread(target=lambda: pending.__setitem__(r['url'], _try(lambda: download(r['url'], audio_file(r)))), daemon=True)
        th.start()
        pending[r['url'] + '#t'] = th

    def _try(f):
        try:
            return f()
        except Exception as e:
            return e

    stats = {'ok': 0, 'skip': 0, 'fail': 0}
    t_all = time.time()
    audio_secs = 0.0
    for n, r in enumerate(todo):
        if a.limit and n >= a.limit:
            break
        if n + 1 < len(todo) and not (a.limit and n + 1 >= a.limit):
            fetch_ahead(todo[n + 1])
        ids = ','.join(c['id'] for c in r['chapters'])
        try:
            wf = words_file(r)
            kept = None
            if os.path.exists(wf):
                with open(wf, encoding='utf8') as f:
                    kept = json.load(f)
            if a.rematch and not kept:
                continue
            if kept and not a.rematch and any(looping(w[2]) for w in kept['words']):
                kept = None  # heard before words that loop were dropped: heard again
            if not kept or ('speech' not in kept and not a.rematch):
                th = pending.pop(r['url'] + '#t', None)
                if th:
                    th.join()
                got = pending.pop(r['url'], None)
                path = got if isinstance(got, str) else download(r['url'], audio_file(r))
                audio = decode(path)
                dur = len(audio) / 16000
                speech = speech_runs(audio)
                if kept:  # words kept from before the stretches of speech were: only those are added
                    heard = kept['words']
                else:
                    t0 = time.time()
                    for attempt in range(4):  # little free memory on this PC: wait and try again
                        try:
                            heard = recognise(audio, r['lang'], a.model_ar if r['lang'] == 'ar' else a.model_en, a.threads, speech)
                            break
                        except (RuntimeError, MemoryError) as e:
                            if 'alloc' not in str(e) or attempt == 3:
                                raise
                            log(f'  out of memory ({e}); waiting to try again')
                            time.sleep(120)
                    el = time.time() - t0
                    audio_secs += dur
                    log(f'[{n + 1}/{len(todo)}] {r["lang"]} {ids}: heard {len(heard)} words in {dur:.0f}s of audio ({dur / max(1, el):.1f}x)')
                with open(wf, 'w', encoding='utf8') as f:
                    json.dump({'url': r['url'], 'dur': round(dur, 2), 'words': heard, 'speech': speech}, f, ensure_ascii=False, separators=(',', ':'))
                del audio
                if not a.keep_audio:
                    os.remove(path)
            else:
                heard, dur, speech = kept['words'], kept['dur'], kept.get('speech')
            results = align_recording(r, heard, dur, a.min_q, speech)
            notes = []
            for c in r['chapters']:
                res = results.get(c['id'], {'skip': 'no text'})
                if 'skip' in res:
                    stats['skip'] += 1
                    notes.append(f'{c["id"]} kept old ({res["skip"]})')
                    continue
                stats['ok'] += 1
                old, how = old_starts(r['lang'], c['id'])
                if old and how != METHOD and len(old) == len(res['starts']):
                    d = sorted(abs(x - y) for x, y in zip(old, res['starts']))
                    notes.append(f'{c["id"]} q={res["q"]} vs {how}: median {d[len(d) // 2]:.2f}s max {d[-1]:.1f}s')
                else:
                    notes.append(f'{c["id"]} q={res["q"]}')
            write(r, results)
            log(f'  {"; ".join(notes)}')
        except Exception as e:
            stats['fail'] += 1
            log(f'[{n + 1}/{len(todo)}] {r["lang"]} {ids}: FAILED {e}')
    el = time.time() - t_all
    log(f'done: {stats["ok"]} chapters timed, {stats["skip"]} kept their old timing, {stats["fail"]} recordings failed; '
        f'{audio_secs / 3600:.1f} h of audio in {el / 3600:.1f} h')


if __name__ == '__main__':
    main()
