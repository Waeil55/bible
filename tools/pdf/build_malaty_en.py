"""Fills the English chapters of Fr. Tadros Yacoub Malaty's explanations that the Coptic Treasures volumes lack,
from his other published English volumes listed in tools/pdf/sources.json.

Input : the PDFs named in sources.json (download them with tools/pdf/fetch_sources.py)
Output: data/commentary/en/malaty/<BookId>/<chapter>.json, the same records as tools/build-malaty-en.js writes,
        only for the chapters a source lists. Each record names its own source.
No AI is involved: the text is the published English edition, split at its chapter headings the same way
build-malaty-en.js splits the Coptic Treasures volumes (this file follows that one step by step).

  python tools/pdf/build_malaty_en.py              # every source
  python tools/pdf/build_malaty_en.py Ezek 2Chr    # some books
  python tools/pdf/build_malaty_en.py --report     # only print what would be written

Afterwards run  node tools/index-en-verses.js <books>  to add the verse index.
"""
import json
import os
import re
import sys
from collections import Counter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pdf_text import read_lines  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'data', 'commentary', 'en', 'malaty')
TOOL = 'tools/pdf/build_malaty_en.py'
BOOKS = {b['id']: b for b in json.load(open(os.path.join(ROOT, 'data', 'books.json'), encoding='utf8'))}

# ---------- number parsing ----------
UNITS = {w: i for i, w in enumerate('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen '
                                    'fifteen sixteen seventeen eighteen nineteen'.split())}
TENS = {'twenty': 20, 'thirty': 30, 'forty': 40, 'fourty': 40, 'fifty': 50, 'sixty': 60, 'seventy': 70, 'eighty': 80, 'ninety': 90}
ORD = {w: i + 1 for i, w in enumerate('first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth'.split())}


def words_to_num(words):
    total, used, any_ = 0, 0, False
    for w in words:
        if w == 'and' and any_:
            used += 1; continue
        if w == 'hundred' and any_:
            total = (total or 1) * 100; used += 1; continue
        if w in UNITS:
            total += UNITS[w]; used += 1; any_ = True; continue
        if w in TENS:
            total += TENS[w]; used += 1; any_ = True; continue
        if w in ORD and not any_:
            return ORD[w], 1
        break
    return (total, used) if any_ else None


def roman_to_num(s):
    if not re.fullmatch(r'[IVXLC]+', s):
        return None
    v = {'I': 1, 'V': 5, 'X': 10, 'L': 50, 'C': 100}
    n = 0
    for i, c in enumerate(s):
        a, b = v[c], v.get(s[i + 1], 0) if i + 1 < len(s) else 0
        n += -a if a < b else a
    return n if 0 < n <= 150 else None


def leading_number(s):
    """A number written as digits, Roman numerals or English words at the start of s: (n, rest) or None."""
    m = re.match(r'^(\d{1,3})\b\s*(.*)$', s, re.S)
    if m:
        return int(m.group(1)), m.group(2)
    m = re.match(r'^([IVXLC]+)\b\s*(.*)$', s, re.S)
    if m and roman_to_num(m.group(1)):
        return roman_to_num(m.group(1)), m.group(2)
    toks = re.split(r'[\s\-–—]+', s)
    w = words_to_num([re.sub(r'[^a-z]', '', t.lower()) for t in toks])
    if not w:
        return None
    consumed, idx = 0, 0
    while consumed < w[1] and idx < len(s):
        mm = re.match(r'^[\s\-–—]*[A-Za-z]+', s[idx:])
        if not mm:
            break
        idx += len(mm.group(0)); consumed += 1
    return w[0], s[idx:]


def parse_heading(text, keyword):
    m = re.match(rf'^\s*({keyword})s?\s*(.*)$', text, re.I)
    if not m:
        return None
    first = leading_number(m.group(2).strip())
    if not first:
        return None
    n, rest = first
    to = None
    rg = re.match(rf'^\s*(?:[-–—&]|to|and|through)\s*(?:(?:{keyword})s?\s*)?(.*)$', rest, re.I | re.S)
    if rg:
        second = leading_number(rg.group(1).strip())
        if second:
            to, rest = second
    return {'n': n, 'to': to, 'rest': rest.strip()}


def is_heading_rest(rest):
    if not rest:
        return True
    if re.search(r'(\.{3,}|\s)\d{1,4}$', rest) and not re.match(r'^[:\-–—(]', rest):
        return False                                    # ends with a page number: a contents line
    if re.match(r'^[:\-–—.,]', rest):
        return len(rest) < 120 and not re.search(r'\s\d{1,4}$', rest)
    if rest.startswith('('):
        return len(rest) < 80
    if re.match(r'^[a-z]', rest):
        return False                                    # the sentence goes on: "Chapter Sixteen presents ..."
    return len(rest) < 90 and rest == rest.upper()


def mode(values):
    c = Counter(values)
    return c.most_common(1)[0][0] if c else None


# ---------- cleaning ----------
PRESENTATION_FORMS = re.compile('[ﭐ-﷿ﹰ-﻿]')
is_mark = lambda l: re.fullmatch(r'\s*\d{1,3}\s*\.?\s*', l['s']) is not None
is_site = lambda l: re.search(r'coptic-treasures', l['s'], re.I) is not None


def drop_footnotes(lines):
    """Footnotes at the bottom of each page (a small note number, then only text smaller than the page's own)."""
    by_page = {}
    for i, l in enumerate(lines):
        by_page.setdefault(l['p'], []).append(i)
    drop = set()
    for idx in by_page.values():
        text = [lines[i] for i in idx if len(lines[i]['s']) > 40 and not is_site(lines[i])]
        if not text:
            continue
        body = mode(l['size'] for l in text)
        real = [i for i in idx if not is_site(lines[i])]
        start = -1
        for k in range(len(real) - 1, -1, -1):
            l = lines[real[k]]
            if l['size'] >= body - 0.5 and not is_mark(l):
                break
            # some volumes print the number and the note on one line ("2 An Answer to the Jews, 9")
            if l['size'] < body - 1 and (is_mark(l) or l.get('note') or re.match(r'^\d{1,3}\s+\S', l['s']) or '(cid:' in l['s']):
                start = k
        if start >= 0:
            drop.update(real[start:])
        drop.update(i for i in real if is_mark(lines[i]) and lines[i]['size'] < body - 1)
    out = []
    for i, l in enumerate(lines):
        if i in drop:
            continue
        pf = len(PRESENTATION_FORMS.findall(l['s']))
        if pf >= 3 and pf / max(1, len(re.sub(r'\s', '', l['s']))) > 0.4:
            continue
        # glyphs the PDF gives no letters for (Arabic references in some volumes) come out as (cid:N)
        if l['s'].count('(cid:') >= 2:
            continue
        l['s'] = re.sub(r'\s*\(cid:\d+\)', '', l['s'])
        out.append(l)
    return out


def clean_lines(lines, pages, drop_patterns):
    """Watermarks, page numbers, running headers and footers."""
    key = lambda l: re.sub(r'\d+', '#', l['s'].lower())
    per_text = {}
    for l in lines:
        per_text.setdefault(key(l), set()).add(l['p'])
    out = []
    for l in lines:
        s = l['s']
        if re.search(r'coptic-treasures\.com', s, re.I) or re.fullmatch(r'[-–—\s]*\d{1,4}[-–—\s]*', s) \
                or re.fullmatch(r'page \d+( of \d+)?', s, re.I) or any(re.search(p, s) for p in drop_patterns):
            continue
        repeated = pages > 8 and len(per_text[key(l)]) > max(4, pages * 0.25) and len(s) < 90
        if repeated:
            if re.match(r'^\s*(chapters?|psalms?)\s*[\dIVXL]', s, re.I):
                l['rep'] = True                         # a running "Chapter N" header may also be the real heading
            else:
                continue
        out.append(l)
    return out


# ---------- chapter headings ----------
def find_chapters(lines, book, any_order=False):
    keyword = 'psalm' if book['id'] == 'Ps' else 'chapter'
    body = mode(l['size'] for l in lines if len(l['s']) > 40) or 12
    cands = []
    for i, l in enumerate(lines):
        h = parse_heading(l['s'], keyword)
        if not h or not h['n']:
            continue
        if h['n'] > book['chapters'] or not is_heading_rest(h['rest']):
            continue
        if h['to'] and (h['to'] <= h['n'] or h['to'] > book['chapters']):
            h['to'] = None
        big = l['size'] >= body + 1
        upper = re.fullmatch(r'[A-Z\s\d\-–—:IVXLC]+', re.split(r'[:\-–—(]', l['s'])[0]) is not None
        alone = len(l['s']) < 60
        if not big and not upper and not alone:
            continue
        wide = (-6 if h['to'] and h['to'] - h['n'] > 3 else 0) + (-3 if l.get('rep') else 0)
        cands.append({'i': i, 'n': h['n'], 'to': h['to'], 'size': l['size'],
                      'score': (3 if big else 0) + (1 if upper else 0) + (1 if alone else 0) + wide})
    for k, c in enumerate(cands):
        end = cands[k + 1]['i'] if k + 1 < len(cands) else len(lines)
        chars = sum(len(lines[j]['s']) for j in range(c['i'] + 1, end))
        c['follow'] = chars
        if chars < 150:
            c['score'] -= 4
        if chars < 400:
            c['score'] -= 30                            # contents lists and back-to-back range titles
    if any_order:
        # The volume prints some chapters out of order: take the best heading of each chapter number,
        # wherever it is, and keep them in the order they are printed.
        best = {}
        for c in cands:
            if c['score'] > -10 and (c['n'] not in best or c['score'] > best[c['n']]['score']):
                best[c['n']] = c
        chain = sorted(best.values(), key=lambda c: c['i'])
    else:
        # best strictly increasing chain by chapter number (weighted longest increasing subsequence)
        bestv, prev = [0] * len(cands), [-1] * len(cands)
        for a in range(len(cands)):
            bestv[a] = 10 + cands[a]['score']
            for b in range(a):
                if cands[b]['n'] < cands[a]['n'] and bestv[b] + 10 + cands[a]['score'] > bestv[a]:
                    bestv[a] = bestv[b] + 10 + cands[a]['score']; prev[a] = b
        chain, a = [], max(range(len(cands)), key=lambda a: bestv[a]) if cands else -1
        while a >= 0:
            chain.insert(0, cands[a]); a = prev[a]
    for k, c in enumerate(chain):
        nx = chain[k + 1] if k + 1 < len(chain) else None
        if c['to'] and nx and c['to'] >= nx['n']:
            c['to'] = nx['n'] - 1 if nx['n'] - 1 > c['n'] else None
    return chain, body


# ---------- HTML ----------
def esc(s):
    return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def to_html(lines, body):
    if not lines:
        return '', ''
    right = mode(round(l['x1'] / 4) * 4 for l in lines if l['size'] <= body + 0.5 and len(l['s']) > 50) or max(l['x1'] for l in lines)
    left = mode(round(l['x0'] / 4) * 4 for l in lines if l['size'] <= body + 0.5) or 0
    blocks, para = [], None

    def flush():
        nonlocal para
        if para and para.strip():
            blocks.append({'t': 'p', 's': para.strip()})
        para = None

    for l in lines:
        s = l['s']
        letters = re.sub(r'[^A-Za-z]', '', s)
        caps = len(letters) >= 4 and letters == letters.upper() and len(s) < 90 and not re.match(r'^[“"‘(]', s)
        if (l['size'] >= body + 1 and len(s) < 140) or caps:
            flush()
            last = blocks[-1] if blocks else None
            if last and last['t'] == 'h' and last['p'] == l['p'] and last['size'] == l['size'] and l['size'] >= body + 1 \
                    and not re.search(r'[.!?:]$', last['s']):
                last['s'] += ' ' + s                    # a heading printed on two lines
            else:
                blocks.append({'t': 'h', 's': s, 'p': l['p'], 'size': l['size']})
            continue
        starts_new = re.match(r'^([+•●▪◦*]|\d{1,2}[.)]\s|[a-h][.)]\s|[“"]?[A-Z][^.]{0,60}:$)', s) or (l['x0'] - left > 14)
        if para is None or starts_new:
            flush(); para = s
        elif para.endswith('-') and not para.endswith(' -'):
            para = para[:-1] + s
        else:
            para += ' ' + s
        if l['x1'] < right - 40 and re.search(r'[.!?:”"’)\]]$', s):
            flush()                                     # the last line of a paragraph stops short of the margin
    flush()
    html = []
    for b in blocks:
        if b['t'] == 'h':
            html.append(f'<h3>{esc(b["s"])}</h3>')
        elif len(b['s']) < 90 and b['s'].endswith(':'):
            html.append(f'<p><b>{esc(b["s"])}</b></p>')
        else:
            html.append(f'<p>{esc(b["s"])}</p>')
    return '\n'.join(html), '\n'.join(b['s'] for b in blocks)


# ---------- building ----------
def chapter_list(spec):
    out = []
    for part in str(spec).split(','):
        a, _, b = part.strip().partition('-')
        out.extend(range(int(a), int(b or a) + 1))
    return out


def build(src):
    book = BOOKS[src['book']]
    path = os.path.join(ROOT, src['file'])
    lines, pages, report = read_lines(path, src.get('ocr', 'eng'))
    skip = set(chapter_list(src['skipPages'])) if src.get('skipPages') else set()   # pages printed twice in the file
    lines = [l for l in lines if l['p'] not in skip]
    lines = clean_lines(drop_footnotes(lines), pages, src.get('dropLines', []))
    chain, body = find_chapters(lines, book, src.get('order') == 'any')
    is_contents = lambda t: re.fullmatch(r'(table of )?contents[.:]?|index[.:]?', t, re.I) is not None
    stop = len(lines)
    last_head = chain[-1]['i'] if chain else 0
    for i in range(last_head + 1, len(lines)):
        if is_contents(lines[i]['s']):
            stop = i; break
    heads = {c['i'] for c in chain}
    keep = lambda i: not lines[i].get('rep') or i in heads
    segs = []
    if chain:
        intro = [lines[i] for i in range(0, chain[0]['i']) if keep(i)]
        if sum(len(l['s']) for l in intro) > 600:
            segs.append({'ch': 0, 'lines': intro})
        # where each section ends: at the next heading printed after it
        starts = sorted(c['i'] for c in chain) + [stop]
        for c in chain:
            end = min(s for s in starts if s > c['i'])
            seg = [lines[i] for i in range(c['i'], max(c['i'] + 1, end)) if keep(i)]
            cut = next((j for j, l in enumerate(seg) if j > 5 and is_contents(l['s'])), -1)
            if cut > 0:
                seg = seg[:cut]
            segs.append({'ch': c['n'], 'to': c['to'], 'lines': seg})
    out = []
    for s in segs:
        html, text = to_html(s['lines'], body)
        if len(text) < 200:
            continue
        chs = list(range(s['ch'], s['to'] + 1)) if s.get('to') else [s['ch']]
        for ch in chs:
            out.append({'ch': ch, 'html': html, 'text': text, 'range': f"{s['ch']}-{s['to']}" if s.get('to') else None,
                        'page': s['lines'][0]['p']})
    return out, pages, report, [c['n'] for c in chain]


def main():
    args = sys.argv[1:]
    report_only = '--report' in args
    only = [a for a in args if not a.startswith('--')]
    cfg = json.load(open(os.path.join(os.path.dirname(__file__), 'sources.json'), encoding='utf8'))
    for src in cfg['malaty']:
        if only and src['book'] not in only:
            continue
        if not os.path.exists(os.path.join(ROOT, src['file'])):
            print(f"{src['book']}: {src['file']} is missing (python tools/pdf/fetch_sources.py)"); continue
        records, pages, report, chain = build(src)
        wanted = chapter_list(src['chapters'])
        got = {r['ch']: r for r in records if r['ch'] in wanted}
        missing = [c for c in wanted if c not in got]
        notes = []
        if report['blank']: notes.append(f"{len(report['blank'])} blank pages")
        if report['ocr']: notes.append('OCR pages ' + ', '.join(f'{p} ({c}%)' for p, c in report['ocr']))
        if report['unreadable']: notes.append('left out, OCR not reliable: ' + ', '.join(f'{p} ({c}%)' for p, c in report['unreadable']))
        if report['no_ocr']: notes.append(f"image-only pages, not read (Tesseract not installed): {report['no_ocr']}")
        print(f"{src['book']:<5} {os.path.basename(src['file'])}: {pages} pages, headings {chain}")
        print(f"      writes {len(got)}/{len(wanted)} chapters" + (f'  MISSING {missing}' if missing else '') + ('  ' + '; '.join(notes) if notes else ''))
        if report_only:
            for ch, r in sorted(got.items()):
                print(f'      {ch:>3}  p{r["page"]:<4} {len(r["text"]):>7} chars  {r["text"][:70]!r}')
            continue
        d = os.path.join(OUT, src['book'])
        os.makedirs(d, exist_ok=True)
        for ch, r in got.items():
            rec = {'book': src['book'], 'chapter': ch, 'author': 'malaty', 'authorName': 'Fr. Tadros Yacoub Malaty', 'lang': 'en',
                   'source': src['source'], 'sourceName': src['sourceName']}
            if src.get('translator'):
                rec['translator'] = src['translator']
            rec.update({'range': r['range'], 'inferredRange': False, 'html': r['html'], 'text': r['text'], 'tool': TOOL})
            with open(os.path.join(d, f'{ch}.json'), 'w', encoding='utf8') as f:
                json.dump(rec, f, ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__':
    main()
