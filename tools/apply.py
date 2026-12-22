#!/usr/bin/env python3
"""Apply changes exported from the website ("Export changes") to bookmarks.json.

    python3 tools/apply.py ~/Downloads/bookmarks-changes-2026-12-22.json
    tools/publish.sh "Apply changes from the website"

The file holds what was rearranged in the browser:
  moves          {url: category}       links moved to another category
  order          {category: [url,…]}   the order of links within a category
  removed        [url,…]               links removed (kept in removed.json, in case)
  newCategories  [{name, group},…]     categories created on the website
  renamed        {url: title}          titles changed on the website
After publishing, the website sees that these changes are in the list and clears them
from the browser by itself.
"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'bookmarks.json')
CATS = os.path.join(ROOT, 'categories.json')
GONE = os.path.join(ROOT, 'removed.json')


def save(path, obj):
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)
        f.write('\n')


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    ch = json.load(open(sys.argv[1], encoding='utf-8'))
    if ch.get('type') != 'bookmarks-changes':
        sys.exit('That file is not an export from the bookmarks website.')
    links = json.load(open(DATA, encoding='utf-8'))
    cats = json.load(open(CATS, encoding='utf-8'))
    known = {c['name'] for c in cats}
    note = []

    for c in ch.get('newCategories', []):
        if c['name'] not in known:
            cats.append({'name': c['name'], 'group': c.get('group') or 'Life'})
            known.add(c['name'])
            note.append(f"new category {c['name']}")

    gone = set(ch.get('removed', []))
    if gone:
        old = json.load(open(GONE, encoding='utf-8')) if os.path.exists(GONE) else []
        save(GONE, old + [e for e in links if e['url'] in gone])
        links = [e for e in links if e['url'] not in gone]
        note.append(f'{len(gone)} removed')

    by = {e['url']: e for e in links}
    n = 0
    for url, cat in ch.get('moves', {}).items():
        if url in by and by[url].get('category') != cat:
            by[url]['category'] = cat
            n += 1
            if cat not in known:
                cats.append({'name': cat, 'group': 'Life'}); known.add(cat)
    if n:
        note.append(f'{n} moved')
    n = 0
    for url, title in ch.get('renamed', {}).items():
        if url in by and title.strip():
            by[url]['title'] = title.strip(); n += 1
    if n:
        note.append(f'{n} renamed')

    # Reorder: within each category, put its links in the given order (others keep theirs, after),
    # and write them back into the slots that category already occupies in the file.
    for cat, urls in ch.get('order', {}).items():
        rank = {u: i for i, u in enumerate(urls)}
        slots = [i for i, e in enumerate(links) if e.get('category') == cat]
        members = sorted((links[i] for i in slots), key=lambda e: rank.get(e['url'], len(rank)))  # stable
        for i, e in zip(slots, members):
            links[i] = e
    if ch.get('order'):
        note.append(f"order set in {len(ch['order'])} categories")

    save(DATA, links)
    save(CATS, cats)
    print('Applied: ' + (', '.join(note) if note else 'nothing new') + f'. bookmarks.json has {len(links)} links.')


if __name__ == '__main__':
    main()
