# Bookmarks

My browser bookmarks, sorted into categories, with search. The list is private: the site
only holds `bookmarks.enc.json`, which the page decrypts in the browser with the password.

## Adding bookmarks

1. Export from the browser (Safari: File → Export → Bookmarks) into `export/`.
2. `python3 tools/import.py export/Bookmarks.html`: adds only the links that are new.
3. `python3 tools/sort.py --left`: gives new links a category and lists the ones it couldn't place.
   A category set by hand (in `bookmarks.json` or on the website) is kept.
4. `tools/publish.sh`: encrypts and pushes. The site updates within a minute or two.

## Rearranging on the website

Click **Arrange**. Drag a line to reorder it, or drop it on a category (in the sidebar or a
heading) to move it. Use ✎ to rename, ✕ to remove, and the menu to move a link or create a new
category. Changes are saved in that browser straight away. To keep them for good:

1. Click **Export changes**. This downloads `bookmarks-changes-<date>.json`.
2. `python3 tools/apply.py ~/Downloads/bookmarks-changes-<date>.json`, then `tools/publish.sh`.
   Removed links are kept in `removed.json`, just in case.

Once the new version is online, the browser notices its changes are already in the list and
clears them.

## Files

| File | On GitHub? | What it is |
|---|---|---|
| `index.html`, `style.css`, `app.js` | yes | the page |
| `bookmarks.enc.json` | yes | the encrypted list and categories |
| `bookmarks.json` | no | the readable list: `title`, `url`, `category`, `folder` (where it was saved in the browser), optional `name` (short label for the top row) and `note` |
| `categories.json` | no | the categories, their groups (Start, Docentura, Work, Life) and their order |
| `tools/sort.py` | no | the sorting rules |

The password comes from the macOS Keychain (the book gallery's, unless one is saved under
the name `bookmarks`). See `tools/lock.py`.

## Tips

- `/` jumps to the search box. Press Enter to open the first result, Esc to clear.
- `…/bookmarks/?q=words` opens the page with that search already typed. To use it as a browser
  search shortcut, add a custom search engine with the address `…/bookmarks/?q=%s`.
- `…/bookmarks/#Music` opens one category.
- The coloured dots show the kind of link (red YouTube, white Wikipedia, blue paper…). Click one in
  the legend to show only those links.
