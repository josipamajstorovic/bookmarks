#!/usr/bin/env python3
"""Fetch each website's own icon once and keep it in icons.json (as small data: URLs).

    python3 tools/icons.py          # fetch icons for sites that don't have one yet
    python3 tools/icons.py --retry  # also try again the sites that failed before

Icons are fetched from the sites themselves (no third-party icon service), shrunk to 40 px
with macOS `sips` when large, and stored next to bookmarks.json. tools/lock.py encrypts them
together with the list, so the website never contacts the bookmarked sites to show icons.
A site with no reachable icon gets "" and the website draws a coloured letter instead.
"""
import base64, json, os, re, ssl, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from urllib.parse import urljoin, urlparse
from urllib.request import Request, urlopen

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'bookmarks.json')
OUT = os.path.join(ROOT, 'icons.json')
UA = {'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15'}
CTX = ssl.create_default_context()
MAXRAW = 200_000


def host(u):
    return (urlparse(u).hostname or '').lower()


def get(url, limit=MAXRAW):
    with urlopen(Request(url, headers=UA), timeout=8, context=CTX) as r:
        return r.read(limit + 1), r.headers.get_content_type(), r.geturl()


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.found = []

    def handle_starttag(self, tag, attrs):
        if tag != 'link':
            return
        a = dict(attrs)
        rel = (a.get('rel') or '').lower()
        if 'icon' in rel and a.get('href'):
            m = re.search(r'(\d+)x\d+', a.get('sizes') or '')
            size = int(m.group(1)) if m else (180 if 'apple' in rel else 16)
            self.found.append((size, a['href']))


def sniff(b):
    if b.startswith(b'\x89PNG'): return 'image/png'
    if b[:3] == b'\xff\xd8\xff': return 'image/jpeg'
    if b[:4] == b'GIF8': return 'image/gif'
    if b[:4] == b'\x00\x00\x01\x00': return 'image/x-icon'
    if b[:4] == b'RIFF' and b[8:12] == b'WEBP': return 'image/webp'
    if b.lstrip()[:5] in (b'<?xml', b'<svg ') or b'<svg' in b[:300]: return 'image/svg+xml'
    return ''


def shrink(b, kind):
    """Make big raster icons a 40 px PNG with sips (built into macOS)."""
    if len(b) <= 2500 or kind == 'image/svg+xml':
        return b, kind
    with tempfile.TemporaryDirectory() as t:
        src, dst = os.path.join(t, 'in'), os.path.join(t, 'out.png')
        open(src, 'wb').write(b)
        r = subprocess.run(['sips', '-s', 'format', 'png', '-Z', '40', src, '--out', dst], capture_output=True)
        if r.returncode == 0 and os.path.exists(dst):
            nb = open(dst, 'rb').read()
            if 0 < len(nb) < len(b):
                return nb, 'image/png'
    return b, kind


def icon_for(h, example):
    cands = []
    for page in (example, f'https://{h}/'):
        try:
            body, ctype, final = get(page, 400_000)
            if 'html' not in ctype:
                continue
            p = Links()
            p.feed(body.decode('utf-8', 'replace'))
            # prefer an icon about 32-192 px; skip giant ones
            for size, href in sorted(p.found, key=lambda x: (x[0] < 32, x[0] > 192, -x[0] if x[0] <= 192 else x[0])):
                cands.append(urljoin(final, href))
            break
        except Exception:
            continue
    cands.append(f'https://{h}/favicon.ico')
    for c in cands:
        if c.startswith('data:'):
            return c if len(c) < 20000 else ''
        try:
            b, ctype, _ = get(c)
        except Exception:
            continue
        if len(b) > MAXRAW or len(b) < 50:
            continue
        kind = sniff(b)
        if not kind:
            continue
        b, kind = shrink(b, kind)
        if len(b) > 24000:
            continue
        return f'data:{kind};base64,{base64.b64encode(b).decode()}'
    return ''


def main():
    links = json.load(open(DATA, encoding='utf-8'))
    icons = json.load(open(OUT)) if os.path.exists(OUT) else {}
    example = {}
    for e in links:
        example.setdefault(host(e['url']), e['url'])
    todo = [h for h in example if h and (h not in icons or ('--retry' in sys.argv and not icons[h]))]
    print(f'Fetching icons for {len(todo)} sites…', flush=True)
    done = 0
    with ThreadPoolExecutor(24) as ex:
        for h, ic in zip(todo, ex.map(lambda h: icon_for(h, example[h]), todo)):
            icons[h] = ic
            done += 1
            if done % 50 == 0:
                print(f'  {done}/{len(todo)}', flush=True)
    json.dump(icons, open(OUT, 'w'), separators=(',', ':'))
    got = sum(1 for h in example if icons.get(h))
    size = os.path.getsize(OUT) // 1024
    print(f'Icons for {got} of {len(example)} sites ({size} KB in icons.json).')


if __name__ == '__main__':
    main()
