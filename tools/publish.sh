#!/bin/sh
# Encrypt bookmarks.json and push the update to GitHub.
set -e
cd "$(dirname "$0")/.."
python3 tools/lock.py
git add -A
git commit -m "${1:-Update bookmarks}" || { echo "Nothing changed."; exit 0; }
git push
