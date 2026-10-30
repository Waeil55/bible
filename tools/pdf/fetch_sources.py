"""Downloads the PDFs listed in tools/pdf/sources.json into sources/ (not in git). Resumable.

  python tools/pdf/fetch_sources.py
"""
import json
import os
import time
import urllib.request

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))


def download(url):
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
            data = urllib.request.urlopen(req, timeout=300).read()
            if data[:5] != b'%PDF-':
                raise ValueError('not a PDF')
            return data
        except Exception:
            if attempt == 3:
                raise
            time.sleep(2 * (attempt + 1))


def main():
    cfg = json.load(open(os.path.join(os.path.dirname(__file__), 'sources.json'), encoding='utf8'))
    for src in cfg['malaty']:
        path = os.path.join(ROOT, src['file'])
        if os.path.exists(path) and os.path.getsize(path) > 10000:
            print(f"{src['file']}: cached"); continue
        os.makedirs(os.path.dirname(path), exist_ok=True)
        try:
            data = download(src['download'])
        except Exception as e:
            print(f"{src['file']}: FAILED {e}"); continue
        with open(path, 'wb') as f:
            f.write(data)
        print(f"{src['file']}: {len(data) / 1e6:.1f} MB")


if __name__ == '__main__':
    main()
