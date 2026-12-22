# Bookmarks

My browser bookmarks, sorted into categories, with search. The list is private: the site
only holds `bookmarks.enc.json`, which the page decrypts in the browser with the password.

## Adding bookmarks

1. Export from the browser (Safari: File → Export → Bookmarks) into `export/`.
2. `python3 tools/import.py export/Bookmarks.html`: adds only the links that are new.
3. `python3 tools/sort.py --left`: gives new links a category and lists the ones it couldn't place.
   To move a link, change its `"category"` in `bookmarks.json`; a category set by hand is kept.
4. `python3 tools/icons.py`: fetches icons for new websites.
5. `tools/publish.sh`: encrypts and pushes. The site updates within a minute or two.

## Files

| File | On GitHub? | What it is |
|---|---|---|
| `index.html`, `style.css`, `app.js` | yes | the page |
| `bookmarks.enc.json` | yes | the encrypted list, icons and categories |
| `bookmarks.json` | no | the readable list: `title`, `url`, `category`, `folder` (where it was saved in the browser), optional `name` (short label for the top row) and `note` |
| `icons.json` | no | website icons |
| `tools/sort.py` | no | the categories and sorting rules |

The password comes from the macOS Keychain (the book gallery's, unless one is saved under
the name `bookmarks`). See `tools/lock.py`.

## Tips

- `/` jumps to the search box. Press Enter to open the first result, Esc to clear.
- `…/bookmarks/?q=words` opens the page with that search already typed. To use it as a browser
  search shortcut, add a custom search engine with the address `…/bookmarks/?q=%s`.
- `…/bookmarks/#Music` opens one category.
