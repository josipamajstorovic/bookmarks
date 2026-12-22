// Bookmarks: decrypts bookmarks.enc.json with the password (see tools/lock.py) and lists the
// links by category, one line each, with search and coloured labels.
// "Arrange" lets you reorder, move, rename and remove links. Those changes are kept in this
// browser and can be exported as a file; tools/apply.py writes them into the list for good.
{
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const web = u => /^https?:\/\//i.test(u || '') ? u : '#';
const fold = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
const PREVIEW = 10;            // links per category on the overview (Docentura shows all)
const FULL_GROUPS = ['Docentura'];

// ---- labels: a coloured dot for the kind of site ----
const PAPER = /(^|\.)(arxiv\.org|eartharxiv\.org|essoar\.org|essopenarchive\.org|doi\.org|sciencedirect\.com|wiley\.com|springer\.com|aps\.org|oup\.com|ieee\.org|researchgate\.net|zenodo\.org|jstor\.org|nature\.com|science\.org|acs\.org|ncbi\.nlm\.nih\.gov|archives-ouvertes\.fr|geoscienceworld\.org|acm\.org|jmlr\.org|figshare\.com|theses\.fr|core\.ac\.uk|confex\.com|copernicus\.org|elsevier\.com|worldscientific\.com)$/;
const NEWS = /(^|\.)(jutarnji\.hr|journal\.hr|tportal\.hr|buro247\.hr|vecernji\.hr|index\.hr|n1info\.com|nytimes\.com|theguardian\.com|calvertjournal\.com|nacional\.hr|telegram\.hr|novilist\.hr|ziher\.hr|ravnododna\.com|muzika\.hr|kulturpunkt\.hr|vizkultura\.hr|mvinfo\.hr|grazia\.hr|6yka\.com|ipress\.hr|slobodnaevropa\.org|sound-report\.com|zenskirecenziraj\.com|dblog\.hr|bug\.hr|seattletimes\.com|forbes\.com|scientificamerican\.com|eos\.org|7dnevno\.hr|culture\.pl|mixmag\.net|thevinylfactory\.com|sib\.net\.hr|nsk\.hr)$/;
const LABELS = [
  { key: 'yt', name: 'YouTube', test: h => /(^|\.)(youtube\.com|youtu\.be)$/.test(h) },
  { key: 'wiki', name: 'Wikipedia', test: h => /wikipedia\.org$/.test(h) },
  { key: 'paper', name: 'Paper', test: (h, u) => PAPER.test(h) || /\.pdf($|[?#])/i.test(u) },
  { key: 'code', name: 'Code', test: h => /(^|\.)github\.com$|gitlab|^git\.|readthedocs|pypi\.org$/.test(h) },
  { key: 'qa', name: 'Q&A', test: h => /stackoverflow\.com$|stackexchange\.com$|^discuss\.|^forum\./.test(h) },
  { key: 'docs', name: 'Files', test: h => /^(drive|docs|keep)\.google\.com$|dropbox\.com$|sharepoint\.com$|onedrive|overleaf\.com$|colab\.research|seafile|filesender/.test(h) },
  { key: 'music', name: 'Music', test: h => /bandcamp\.com$|last\.fm$|mixcloud\.com$|soundcloud\.com$|discogs\.com$|deezer\.com$|spotify\.com$|rateyourmusic\.com$|musescore\.com$/.test(h) },
  { key: 'news', name: 'Article', test: h => NEWS.test(h) },
  { key: 'social', name: 'Social', test: h => /(^|\.)(facebook\.com|instagram\.com|twitter\.com|x\.com|tumblr\.com|pinterest\.com|reddit\.com|linktr\.ee|linkedin\.com|substack\.com|flickr\.com|letterboxd\.com|goodreads\.com)$/.test(h) },
  { key: 'shop', name: 'Shop', test: (h, u, e) => /(^|\.)(amazon\.[a-z.]+|etsy\.com|zalando\.[a-z]+|reserved\.com|decathlon\.[a-z]+)$|^shop\./.test(h) || e.category === 'Shopping' },
];
const labelOf = e => (LABELS.find(l => l.test(e.host, e.url, e)) || {}).key || '';

// ---- data ----
let base = [], baseBy = {}, baseCats = [];   // as published
let cats = [], links = [], byCat = {};        // with this browser's changes
let q = '', onlyLabel = '', arranging = false;

// ---- changes kept in this browser ----
const CHANGES = 'bookmarks.changes';
const empty = () => ({ moves: {}, order: {}, removed: [], newCategories: [], renamed: {} });
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
let ch = { ...empty(), ...load(CHANGES, {}) };
let undo = [];
const nChanges = () => Object.keys(ch.moves).length + Object.keys(ch.order).length + ch.removed.length + ch.newCategories.length + Object.keys(ch.renamed).length;
const host = u => { try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };

function niceTitle(t, url) {
  t = (t || '').trim();
  if (t && !/^https?:\/\//i.test(t)) return t;
  try {
    const u = new URL(url), last = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || '');
    return (last ? last.replace(/\.(pdf|html?)$/i, '').replace(/[-_+]+/g, ' ') + ' — ' : '') + u.hostname.replace(/^www\./, '');
  } catch { return t || url; }
}

// Build the lists shown: published data + changes. withOrder=false leaves out ch.order.
function compute(withOrder = true) {
  const gone = new Set(ch.removed);
  const cs = [...baseCats];
  for (const c of ch.newCategories) if (!cs.some(x => x.name === c.name)) cs.push(c);
  const ls = base.filter(e => !gone.has(e.url)).map(e => {
    const category = ch.moves[e.url] || e.category;
    const title = ch.renamed[e.url] || e.title;
    return { ...e, category, title, find: fold([title, e.host, category, e.folder, e.note, LABELS.find(l => l.key === e.label)?.name].join(' ')) };
  });
  const by = {};
  for (const e of ls) (by[e.category] ||= []).push(e);
  for (const name of Object.keys(by)) if (!cs.some(c => c.name === name)) cs.push({ name, group: 'Life' });
  if (withOrder) for (const [cat, urls] of Object.entries(ch.order)) {
    if (!by[cat]) continue;
    const rank = new Map(urls.map((u, i) => [u, i]));
    by[cat] = [...by[cat]].sort((a, b) => (rank.get(a.url) ?? 1e9) - (rank.get(b.url) ?? 1e9));
  }
  return { cs, ls, by };
}

// Forget changes the published list already contains (after tools/apply.py + publish).
function prune() {
  for (const [u, c] of Object.entries(ch.moves)) if (!baseBy[u] || baseBy[u].category === c) delete ch.moves[u];
  for (const [u, t] of Object.entries(ch.renamed)) if (!baseBy[u] || baseBy[u].title === t) delete ch.renamed[u];
  ch.removed = ch.removed.filter(u => baseBy[u]);
  ch.newCategories = ch.newCategories.filter(c => !baseCats.some(b => b.name === c.name));
  const plain = compute(false).by;
  for (const [cat, urls] of Object.entries(ch.order)) {
    const now = plain[cat] || [];
    const rank = new Map(urls.map((u, i) => [u, i]));
    const sorted = [...now].sort((a, b) => (rank.get(a.url) ?? 1e9) - (rank.get(b.url) ?? 1e9));
    if (sorted.every((e, i) => e === now[i])) delete ch.order[cat];
    else ch.order[cat] = urls.filter(u => now.some(e => e.url === u));
  }
}

function refresh() {
  prune(); store(CHANGES, ch);
  const r = compute(); cats = r.cs; links = r.ls; byCat = r.by;
  render();
}
function change(fn) { undo.push(JSON.stringify(ch)); if (undo.length > 100) undo.shift(); fn(); refresh(); }

// ---- the changes you can make ----
function moveTo(url, cat, target = null, after = false) {
  change(() => {
    const was = baseBy[url].category;
    if (cat === was) delete ch.moves[url]; else ch.moves[url] = cat;
    const list = (byCat[cat] || []).map(e => e.url).filter(u => u !== url);
    if (target) list.splice(list.indexOf(target) + (after ? 1 : 0), 0, url);
    else list.push(url);
    ch.order[cat] = list;
  });
}
function newCategory(url) {
  const name = (prompt('Name of the new category:') || '').trim();
  if (!name) { render(); return; }
  if (!cats.some(c => c.name === name)) {
    const from = links.find(e => e.url === url)?.category;
    const group = cats.find(c => c.name === from)?.group;
    ch.newCategories.push({ name, group: group && group !== 'Start' ? group : 'Life' });
  }
  moveTo(url, name);
}
function rename(url) {
  const e = links.find(x => x.url === url);
  const t = prompt('Title:', e.title);
  if (t == null || !t.trim() || t.trim() === e.title) return;
  change(() => { if (t.trim() === baseBy[url].title) delete ch.renamed[url]; else ch.renamed[url] = t.trim(); });
}
function remove(url) { change(() => { ch.removed.push(url); }); }

function exportChanges() {
  const out = { type: 'bookmarks-changes', exported: new Date().toISOString(), ...ch };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' }));
  a.download = `bookmarks-changes-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  $('#exportBtn').textContent = 'Exported ✓';
  setTimeout(() => { $('#exportBtn').textContent = 'Export changes'; }, 3000);
}

// ---- drawing ----
const current = () => decodeURIComponent(location.hash.slice(1)) || 'All';
function go(cat) {
  const h = cat === 'All' ? '' : '#' + encodeURIComponent(cat);
  if (location.hash !== h) history.pushState(null, '', h || location.pathname + location.search);
  q = ''; $('#q').value = '';
  render(); window.scrollTo({ top: 0 });
}
addEventListener('popstate', () => render());

function mark(text, words) {
  const f = fold(text);
  if (!words.length || f.length !== text.length) return esc(text);
  const hits = [];
  for (const w of words) { let i = f.indexOf(w); while (i >= 0) { hits.push([i, i + w.length]); i = f.indexOf(w, i + w.length); } }
  hits.sort((a, b) => a[0] - b[0]);
  let out = '', at = 0;
  for (const [a, b] of hits) { if (a < at) continue; out += esc(text.slice(at, a)) + '<mark>' + esc(text.slice(a, b)) + '</mark>'; at = b; }
  return out + esc(text.slice(at));
}

let moveOptions = '';
function buildMoveOptions() {
  let out = '<option value="">Move to…</option>', g = '';
  for (const c of cats) {
    if (c.group !== g) { if (g) out += '</optgroup>'; g = c.group; out += `<optgroup label="${esc(g)}">`; }
    out += `<option>${esc(c.name)}</option>`;
  }
  moveOptions = out + '</optgroup><option value="+">New category…</option>';
}

const dot = e => `<i class="dot${e.label ? ' l-' + e.label : ''}" aria-hidden="true"></i>`;
function row(e, words = [], showCat = false) {
  const tools = arranging ? `<span class="tools"><button type="button" class="ren" title="Rename" aria-label="Rename">✎</button><select class="mv" aria-label="Move to category">${moveOptions}</select><button type="button" class="rm" title="Remove" aria-label="Remove">✕</button></span>` : '';
  return `<div class="item" data-url="${esc(e.url)}"${arranging ? ' draggable="true"' : ''}><a href="${esc(web(e.url))}" target="_blank" rel="noopener noreferrer" draggable="false" title="${esc(e.title + '\n' + e.url + (e.folder ? '\nSaved in: ' + e.folder : ''))}">${dot(e)}<span class="t">${mark(e.title, words)}</span><span class="d">${showCat ? esc(e.category) : esc(e.host)}</span></a>${tools}</div>`;
}
const chip = e => `<div class="item pill" data-url="${esc(e.url)}"${arranging ? ' draggable="true"' : ''}><a href="${esc(web(e.url))}" target="_blank" rel="noopener noreferrer" draggable="false" title="${esc(e.title)}">${dot(e)}<span>${esc(e.name || e.short)}</span></a>${arranging ? '<button type="button" class="rm" title="Remove" aria-label="Remove">✕</button>' : ''}</div>`;

function side(active) {
  const btn = (name, n) => `<button class="cat" type="button" data-cat="${esc(name)}"${name === 'All' ? '' : ` data-drop="${esc(name)}"`} aria-current="${name === active}">${esc(name)}<b>${n}</b></button>`;
  let out = btn('All', links.length), group = '';
  for (const c of cats) {
    const n = (byCat[c.name] || []).length;
    if (!n && !ch.newCategories.some(x => x.name === c.name)) continue;
    if (c.group !== group) { group = c.group; out += `<h3>${esc(group)}</h3>`; }
    out += btn(c.name, n);
  }
  $('#side').innerHTML = out;
  const on = $('#side [aria-current=true]');
  if (on && getComputedStyle($('#side')).display === 'flex') $('#side').scrollLeft = on.offsetLeft - 16;
}

function section(c, list, limit) {
  const more = limit && list.length > limit;
  return `<section><div class="sh" data-drop="${esc(c.name)}"><h2><a href="#${esc(encodeURIComponent(c.name))}" data-cat="${esc(c.name)}">${esc(c.name)}</a><small>${list.length}</small></h2>${more ? `<button class="more" type="button" data-cat="${esc(c.name)}">Show all ${list.length} →</button>` : ''}</div>
    <div class="rows">${(more ? list.slice(0, limit) : list).map(e => row(e)).join('') || '<p class="muted">Empty. Drop links here.</p>'}</div></section>`;
}

function toolbar() {
  const counts = {};
  for (const e of links) counts[e.label] = (counts[e.label] || 0) + 1;
  $('#legend').innerHTML = LABELS.filter(l => counts[l.key]).map(l =>
    `<button type="button" class="lab" data-label="${l.key}" aria-pressed="${onlyLabel === l.key}"><i class="dot l-${l.key}"></i>${esc(l.name)} <b>${counts[l.key]}</b></button>`).join('');
  $('#arrange').setAttribute('aria-pressed', arranging);
  $('#arrange').textContent = arranging ? 'Done arranging' : 'Arrange';
  const n = nChanges();
  $('#changes').hidden = !n && !arranging;
  $('#changesText').innerHTML = n
    ? `<b>${n} change${n > 1 ? 's' : ''}</b> saved in this browser only. Export them and send me the file to keep them for good.`
    : 'Drag a line to reorder it, or drop it on a category to move it. ✎ renames, ✕ removes.';
  $('#exportBtn').hidden = !n; $('#discardBtn').hidden = !n; $('#undoBtn').hidden = !undo.length;
}

function render() {
  document.body.classList.toggle('arranging', arranging);
  buildMoveOptions();
  const active = current();
  const words = fold(q).split(/\s+/).filter(Boolean);
  const filtering = words.length || onlyLabel;
  side(filtering ? '' : active);
  toolbar();
  let html = '';
  if (filtering) {
    const hits = links.filter(e => (!onlyLabel || e.label === onlyLabel) && words.every(w => e.find.includes(w)));
    $('#tip').innerHTML = words.length ? (hits.length ? `${hits.length} found. <b>Enter</b> opens the first, <b>Esc</b> clears.` : 'Nothing found. <b>Esc</b> clears.') : 'Press <b>/</b> to search, <b>Enter</b> to open the first result.';
    const what = [words.length ? `“${esc(q)}”` : '', onlyLabel ? esc(LABELS.find(l => l.key === onlyLabel).name) : ''].filter(Boolean).join(' · ');
    html = hits.length
      ? `<section><div class="sh"><h2>${what}<small>${hits.length}</small></h2></div><div class="rows">${hits.slice(0, 500).map(e => row(e, words, true)).join('')}</div></section>`
      : `<div class="none"><b>Nothing matches ${what}.</b><br>Search looks in titles, website names, categories and the folders they were saved in.</div>`;
  } else {
    $('#tip').innerHTML = 'Press <b>/</b> to search, <b>Enter</b> to open the first result.';
    if (active === 'All') {
      for (const c of cats.filter(c => c.group === 'Start')) if ((byCat[c.name] || []).length)
        html += `<h2 class="sl" data-drop="${esc(c.name)}">${esc(c.name)}</h2><div class="pills">${byCat[c.name].map(chip).join('')}</div>`;
      let group = '';
      for (const c of cats) {
        if (c.group === 'Start' || !(byCat[c.name] || []).length) continue;
        if (c.group !== group) { group = c.group; html += `<h2 class="gh">${esc(group)}</h2>`; }
        html += section(c, byCat[c.name], FULL_GROUPS.includes(c.group) ? 0 : PREVIEW);
      }
    } else {
      const c = cats.find(x => x.name === active);
      html = c ? section(c, byCat[active] || [], 0) : `<div class="none"><b>There is no category called “${esc(active)}”.</b></div>`;
    }
  }
  $('#main').innerHTML = html;
}

// ---- clicks and keys ----
document.addEventListener('click', e => {
  const t = e.target;
  if (t.closest('.rm')) return remove(t.closest('.item').dataset.url);
  if (t.closest('.ren')) return rename(t.closest('.item').dataset.url);
  if (arranging && t.closest('.item a')) { e.preventDefault(); return; }
  const lab = t.closest('[data-label]');
  if (lab) { onlyLabel = onlyLabel === lab.dataset.label ? '' : lab.dataset.label; render(); return; }
  const b = t.closest('[data-cat]');
  if (b) { e.preventDefault(); onlyLabel = ''; go(b.dataset.cat); }
});
document.addEventListener('change', e => {
  if (!e.target.matches('.mv')) return;
  const url = e.target.closest('.item').dataset.url, v = e.target.value;
  if (v === '+') newCategory(url); else if (v) moveTo(url, v);
});
$('#arrange').addEventListener('click', () => { arranging = !arranging; render(); });
$('#exportBtn').addEventListener('click', exportChanges);
const undoOnce = () => { if (undo.length) { ch = JSON.parse(undo.pop()); refresh(); } };
$('#undoBtn').addEventListener('click', undoOnce);
$('#discardBtn').addEventListener('click', () => {
  if (confirm('Throw away all changes made in this browser? Export them first if you want to keep them.')) change(() => { ch = empty(); });
});
$('#q').addEventListener('input', () => { q = $('#q').value; render(); });
$('#q').addEventListener('keydown', e => {
  if (e.key === 'Enter') { const a = $('#main .item a'); if (a && q.trim()) window.open(a.href, '_blank', 'noopener'); }
  if (e.key === 'Escape') { q = ''; $('#q').value = ''; onlyLabel = ''; render(); }
});
document.addEventListener('keydown', e => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
  if (e.key === '/' && !typing && !document.body.classList.contains('locked')) { e.preventDefault(); $('#q').focus(); }
  if ((e.metaKey || e.ctrlKey) && e.key === 'z' && !typing && undo.length) { e.preventDefault(); undoOnce(); }
});

// ---- drag and drop (in Arrange mode) ----
let dragUrl = null;
const clearMarks = () => $$('.drop-before,.drop-after,.drop-into').forEach(x => x.classList.remove('drop-before', 'drop-after', 'drop-into'));
document.addEventListener('dragstart', e => {
  const it = e.target.closest?.('.item[draggable=true]');
  if (!it) return;
  dragUrl = it.dataset.url;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', dragUrl);
  requestAnimationFrame(() => it.classList.add('dragging'));
});
document.addEventListener('dragend', () => { dragUrl = null; clearMarks(); $$('.dragging').forEach(x => x.classList.remove('dragging')); });
function dropSpot(e) {
  const it = e.target.closest?.('.item');
  if (it) {
    if (it.dataset.url === dragUrl) return null;
    const r = it.getBoundingClientRect();
    return { el: it, after: it.classList.contains('pill') ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2 };
  }
  const d = e.target.closest?.('[data-drop]');
  return d ? { el: d, into: true } : null;
}
document.addEventListener('dragover', e => {
  if (!dragUrl) return;
  const s = dropSpot(e);
  clearMarks();
  if (!s) return;
  e.preventDefault(); e.dataTransfer.dropEffect = 'move';
  s.el.classList.add(s.into ? 'drop-into' : s.after ? 'drop-after' : 'drop-before');
});
document.addEventListener('drop', e => {
  if (!dragUrl) return;
  const s = dropSpot(e), url = dragUrl;
  clearMarks();
  if (!s) return;
  e.preventDefault();
  if (s.into) moveTo(url, s.el.dataset.drop);
  else {
    const target = links.find(x => x.url === s.el.dataset.url);
    if (target) moveTo(url, target.category, target.url, s.after);
  }
});

function start(data) {
  baseCats = data.categories || [];
  base = (data.links || []).filter(e => e && e.url).map(e => {
    const h = host(e.url), title = niceTitle(e.title, e.url);
    const x = { ...e, title, host: h, category: e.category || 'Unsorted', short: title.split(/\s[-–|:•]\s|\s\(|:\s/)[0].slice(0, 36) };
    x.label = labelOf(x);
    return x;
  });
  baseBy = Object.fromEntries(base.map(e => [e.url, e]));
  document.body.classList.remove('locked'); $('#lock').hidden = true;
  const pre = new URLSearchParams(location.search).get('q');
  if (pre) { q = pre; $('#q').value = pre; }
  refresh();
  const n = cats.filter(c => (byCat[c.name] || []).length).length;
  $('#count').textContent = `${links.length.toLocaleString('en')} links in ${n} categories.`;
}

// ---- private list: bookmarks.enc.json is decrypted here with the password ----
const KEYSTORE = 'bookmarks.key';
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const tob64 = b => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
async function deriveBits(pw, enc) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: unb64(enc.salt), iterations: enc.iter, hash: 'SHA-256' }, k, 512));
}
async function decrypt(enc, bits) {
  const iv = unb64(enc.iv), ct = unb64(enc.ct), signed = new Uint8Array(iv.length + ct.length);
  signed.set(iv); signed.set(ct, iv.length);
  const mk = await crypto.subtle.importKey('raw', bits.slice(32), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  if (!(await crypto.subtle.verify('HMAC', mk, unb64(enc.mac), signed))) throw new Error('wrong password');
  const ek = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-CBC', false, ['decrypt']);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-CBC', iv }, ek, ct)));
}
function showLock(enc, msg) {
  document.body.classList.add('locked'); $('#lock').hidden = false; $('#lockBtn').hidden = true;
  $('#lockMsg').textContent = msg || '';
  $('#lock').onsubmit = async e => {
    e.preventDefault();
    $('#unlockBtn').disabled = true; $('#lockMsg').className = 'muted'; $('#lockMsg').textContent = 'Unlocking…';
    try {
      const bits = await deriveBits($('#pw').value, enc);
      const data = await decrypt(enc, bits);
      if ($('#remember').checked) store(KEYSTORE, { salt: enc.salt, bits: tob64(bits) });
      $('#pw').value = ''; $('#lockMsg').textContent = '';
      $('#lockBtn').hidden = false;
      start(data);
    } catch { $('#lockMsg').className = ''; $('#lockMsg').textContent = 'That password doesn’t match. Try again.'; }
    $('#unlockBtn').disabled = false;
  };
  $('#pw').focus();
}
$('#lockBtn').addEventListener('click', () => { try { localStorage.removeItem(KEYSTORE); } catch {} location.reload(); });

(async () => {
  let enc = null;
  try { const r = await fetch('bookmarks.enc.json', { cache: 'no-cache' }); if (r.ok) enc = await r.json(); } catch {}
  if (!enc) return showLock({}, 'The bookmark list could not be loaded. Try reloading the page.');
  if (!crypto?.subtle) return showLock(enc, 'This browser can’t unlock the list here. Open it over https or from localhost.');
  const saved = load(KEYSTORE, null);
  if (saved && saved.salt === enc.salt) {
    try { const data = await decrypt(enc, unb64(saved.bits)); $('#lockBtn').hidden = false; return start(data); } catch {}
  }
  showLock(enc, saved ? 'The password has changed. Enter the new one.' : '');
})();
}
