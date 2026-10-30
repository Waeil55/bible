"""Reads the text lines of a PDF, with their page, position and font size.

Pages with a text layer are read with pdfplumber. A page without one (a scan) is read with Tesseract OCR when it is
installed, in the language given (eng, ara); OCR text is kept only when Tesseract is confident about it, otherwise the
page is reported as unreadable and left out. Nothing is guessed or rewritten.
"""
import re
import shutil
import statistics

import pdfplumber

OCR_MIN_CONFIDENCE = 80     # mean word confidence (0-100) a scanned page needs before its text is kept
OCR_DPI = 300


def _tesseract():
    try:
        import pytesseract
    except ImportError:
        return None
    exe = shutil.which('tesseract') or r'C:\Program Files\Tesseract-OCR\tesseract.exe'
    if not shutil.which('tesseract'):
        import os
        if not os.path.exists(exe):
            return None
        pytesseract.pytesseract.tesseract_cmd = exe
    return pytesseract


def _text_lines(page, pno):
    """Lines of a page that has a text layer: words grouped by their baseline."""
    # (sizes are read from each word's characters: grouping words by size would cut a word where its font changes)
    words = page.extract_words(keep_blank_chars=False, use_text_flow=False, return_chars=True,
                               x_tolerance=1.5, x_tolerance_ratio=0.15, y_tolerance=2.5)
    for w in words:
        w['size'] = max((c['size'] for c in w['chars']), default=0)
    words.sort(key=lambda w: (round(w['top']), w['x0']))
    lines, cur = [], None
    for w in words:
        if cur is None or abs(cur['top'] - w['top']) > 2.5:
            if cur:
                lines.append(cur)
            cur = {'p': pno, 'top': w['top'], 'words': []}
        cur['words'].append(w)
    if cur:
        lines.append(cur)
    out = []
    for l in lines:
        ws = sorted(l['words'], key=lambda w: w['x0'])
        size = max(w['size'] for w in ws)
        # note numbers printed small and raised inside a line of text ("... their ways³.]") are not text;
        # "small" is measured against the size most of the line's letters have (a big first letter must not count)
        common = statistics.mode(round(c['size'], 1) for w in ws for c in w['chars'] if c['text'].strip())
        texts, note_start = [], False
        for k, w in enumerate(ws):
            if k == 0 and w['chars'][0]['text'].isdigit() and w['chars'][0]['size'] < common * 0.8:
                note_start = True                   # a footnote that starts with its (small) number
            if any(c['text'].isdigit() and c['size'] < common * 0.8 for c in w['chars']):
                w['text'] = ''.join(c['text'] for c in w['chars'] if not (c['text'].isdigit() and c['size'] < common * 0.8))
            if w['text']:
                texts.append(w['text'])
        s = re.sub(r' (?=[.,;:\])](\s|$))', '', ' '.join(texts)) if len(texts) < len(ws) else ' '.join(texts)
        out.append({'p': pno, 'y': l['top'], 'x0': min(w['x0'] for w in ws), 'x1': max(w['x1'] for w in ws),
                    'size': round(size * 10) / 10, 's': s, 'note': note_start})
    return out


def _ocr_lines(page, pno, lang, tess):
    """Lines of a scanned page by OCR, or (None, confidence) when the result is not reliable."""
    img = page.to_image(resolution=OCR_DPI).original
    data = tess.image_to_data(img, lang=lang, output_type=tess.Output.DICT)
    scale = 72 / OCR_DPI
    groups, confs = {}, []
    for i, word in enumerate(data['text']):
        word = word.strip()
        conf = float(data['conf'][i])
        if not word or conf < 0:
            continue
        confs.append(conf)
        key = (data['block_num'][i], data['par_num'][i], data['line_num'][i])
        g = groups.setdefault(key, {'words': [], 'x0': 1e9, 'x1': 0, 'top': 1e9, 'h': []})
        x, y, w, h = (data[k][i] * scale for k in ('left', 'top', 'width', 'height'))
        g['words'].append((x, word))
        g['x0'], g['x1'], g['top'] = min(g['x0'], x), max(g['x1'], x + w), min(g['top'], y)
        g['h'].append(h)
    mean = statistics.mean(confs) if confs else 0
    if mean < OCR_MIN_CONFIDENCE:
        return None, mean
    out = []
    for g in sorted(groups.values(), key=lambda g: (round(g['top']), g['x0'])):
        size = round(statistics.median(g['h']) * 1.35 * 10) / 10  # cap height -> font size, roughly
        out.append({'p': pno, 'y': g['top'], 'x0': g['x0'], 'x1': g['x1'], 'size': size, 's': ' '.join(t for _, t in sorted(g['words']))})
    return out, mean


def read_lines(path, ocr_lang='eng'):
    """Returns (lines, pages, report). report lists blank pages, OCR'd pages and pages left out."""
    report = {'blank': [], 'ocr': [], 'unreadable': [], 'no_ocr': []}
    lines = []
    tess = None
    with pdfplumber.open(path) as pdf:
        pages = len(pdf.pages)
        for pno, page in enumerate(pdf.pages, 1):
            got = _text_lines(page, pno)
            if sum(len(l['s']) for l in got) >= 20:
                lines.extend(got)
                continue
            if not page.images:
                report['blank'].append(pno)            # a white page, or only a few characters
                lines.extend(got)
                continue
            if tess is None:
                tess = _tesseract() or False
            if not tess:
                report['no_ocr'].append(pno)           # a scan, but Tesseract is not installed
                continue
            got, conf = _ocr_lines(page, pno, ocr_lang, tess)
            if got is None:
                report['unreadable'].append((pno, round(conf)))
                continue
            report['ocr'].append((pno, round(conf)))
            lines.extend(got)
            page.flush_cache()
    for l in lines:
        l['s'] = re.sub(r'\s+', ' ', l['s'].replace('\u2010', '-')).strip()
    return [l for l in lines if l['s']], pages, report
