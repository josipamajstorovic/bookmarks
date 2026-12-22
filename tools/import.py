#!/usr/bin/env python3
"""Read a browser bookmarks export (Safari, Chrome, Firefox: the Netscape bookmarks.html format).

    python3 tools/import.py export/Bookmarks.html --tree     # show the folder tree with counts
    python3 tools/import.py export/Bookmarks.html            # add new links to bookmarks.json

Links already in bookmarks.json (same address) are left as they are, so edits made there are kept.
Each new link gets "folder": the path of folders it was in, which tools/sort.py maps to a category.
"""
import html, json, os, sys
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'bookmarks.json')


class Parser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.path, self.pending, self.links = [], None, []
        self.cur = None  # 'h3' or link dict while reading its text

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'h3':
            self.cur, self.pending = 'h3', ''
        elif tag == 'dl':
            self.path.append(self.pending if self.pending is not None else '')
            self.pending = None
        elif tag == 'a' and a.get('href'):
            self.cur = {'url': a['href'], 'title': '', 'folder': [p for p in self.path if p],
                        'added': a.get('add_date', ''), 'icon': a.get('icon', '')}

    def handle_endtag(self, tag):
        if tag == 'dl' and self.path:
            self.path.pop()
        elif tag == 'h3':
            self.cur = None
        elif tag == 'a' and isinstance(self.cur, dict):
            self.links.append(self.cur)
            self.cur = None

    def handle_data(self, d):
        if self.cur == 'h3':
            self.pending += d
        elif isinstance(self.cur, dict):
            self.cur['title'] += d


def read(path):
    p = Parser()
    p.feed(open(path, encoding='utf-8', errors='replace').read())
    out = []
    for l in p.links:
        if not l['url'].lower().startswith(('http://', 'https://')):
            continue  # skip javascript:, file:, place: and similar
        l['title'] = html.unescape(' '.join(l['title'].split())) or l['url']
        l['folder'] = [f.strip() for f in l['folder']]
        out.append(l)
    return out


def tree(links):
    counts = {}
    for l in links:
        for i in range(1, len(l['folder']) + 1):
            k = ' / '.join(l['folder'][:i])
            counts[k] = counts.get(k, 0) + (1 if i == len(l['folder']) else 0)
        if not l['folder']:
            counts['(top level)'] = counts.get('(top level)', 0) + 1
    for k in sorted(counts):
        print(f"{'    ' * k.count(' / ')}{k.split(' / ')[-1]}  ({counts[k]})")


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    links = read(sys.argv[1])
    if '--tree' in sys.argv:
        tree(links)
        print(f'\n{len(links)} links')
        return
    have = json.load(open(OUT, encoding='utf-8')) if os.path.exists(OUT) else []
    known = {x['url'] for x in have}
    new = []
    for l in links:
        if l['url'] in known:
            continue
        known.add(l['url'])
        e = {'title': l['title'], 'url': l['url'], 'folder': ' / '.join(l['folder'])}
        if l['added']:
            e['added'] = l['added']
        new.append(e)
    with open(OUT, 'w', encoding='utf-8') as f:
        json.dump(have + new, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(f'Added {len(new)} new links ({len(links) - len(new)} were already there or repeated). bookmarks.json now has {len(have) + len(new)}.')


if __name__ == '__main__':
    main()
