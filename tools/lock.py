#!/usr/bin/env python3
"""Encrypt bookmarks.json (with icons.json and the category list) into bookmarks.enc.json.

The password is read from the macOS Keychain: service "bookmarks" if you set one, otherwise the
book gallery's ("book-gallery"), so one password opens both sites. To give this site its own:
    security add-generic-password -U -a "$USER" -s bookmarks -w
(it asks for the password twice and never shows it).

Encryption: PBKDF2-SHA256 (600,000 rounds) derives 64 bytes from the password and a random salt;
the first 32 are an AES-256-CBC key, the last 32 an HMAC-SHA256 key (encrypt-then-MAC).
The website (app.js) reverses this with the browser's Web Crypto API.
Only the Python standard library and the openssl command are used.
"""
import base64, hashlib, hmac, json, os, subprocess, sys
from urllib.parse import urlparse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PLAIN = os.path.join(ROOT, 'bookmarks.json')
ICONS = os.path.join(ROOT, 'icons.json')
ENC = os.path.join(ROOT, 'bookmarks.enc.json')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sort import CATEGORIES
ITER = 600_000
b64 = lambda b: base64.b64encode(b).decode()


def password():
    if os.environ.get('BOOKMARKS_PASSWORD'):  # for testing only
        return os.environ['BOOKMARKS_PASSWORD']
    for service in ('bookmarks', 'book-gallery'):
        r = subprocess.run(['security', 'find-generic-password', '-s', service, '-w'], capture_output=True, text=True)
        if r.returncode == 0:
            return r.stdout.rstrip('\n')
    sys.exit('No password in the Keychain yet. Set one with:\n'
             '  security add-generic-password -U -a "$USER" -s bookmarks -w')


def derive(pw, salt):
    k = hashlib.pbkdf2_hmac('sha256', pw.encode(), salt, ITER, 64)
    return k[:32], k[32:]


def main():
    pw = password()
    links = json.load(open(PLAIN, encoding='utf-8'))  # check it parses before encrypting
    icons = json.load(open(ICONS)) if os.path.exists(ICONS) else {}
    hosts = {(urlparse(e['url']).hostname or '').lower() for e in links}
    data = {'categories': [{'name': c, 'group': g} for c, g in CATEGORIES.items()],
            'links': links, 'icons': {h: v for h, v in icons.items() if v and h in hosts}}
    plain = json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode()

    # Keep the old salt while the password is unchanged, so devices that remember it stay unlocked.
    salt = None
    if os.path.exists(ENC):
        old = json.load(open(ENC))
        s = base64.b64decode(old['salt'])
        _, mk = derive(pw, s)
        if hmac.compare_digest(hmac.new(mk, base64.b64decode(old['iv']) + base64.b64decode(old['ct']), 'sha256').digest(),
                               base64.b64decode(old['mac'])):
            salt = s
    if salt is None:
        salt = os.urandom(16)
    ek, mk = derive(pw, salt)
    iv = os.urandom(16)
    ct = subprocess.run(['openssl', 'enc', '-aes-256-cbc', '-K', ek.hex(), '-iv', iv.hex()],
                        input=plain, capture_output=True, check=True).stdout
    mac = hmac.new(mk, iv + ct, 'sha256').digest()
    out = {'v': 1, 'kdf': 'PBKDF2-SHA256', 'iter': ITER, 'salt': b64(salt), 'iv': b64(iv), 'ct': b64(ct), 'mac': b64(mac)}
    with open(ENC, 'w') as f:
        json.dump(out, f, indent=1)
        f.write('\n')
    print(f'Encrypted {len(links)} bookmarks into bookmarks.enc.json ({os.path.getsize(ENC) // 1024} KB)')


if __name__ == '__main__':
    main()
