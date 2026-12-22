// Bookmarks: decrypts bookmarks.enc.json with the password (see tools/lock.py) and shows the
// links by category, with search. Nothing is sent anywhere; icons come inside the encrypted file.
{
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const web = u => /^https?:\/\//i.test(u || '') ? u : '#';
const fold = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const COLORS = ['#2433d6','#d93a22','#0f6e8c','#6b3fa0','#c2410c','#0f766e','#7a1f2b','#4d5bd6','#a16207','#be185d'];
const PREVIEW = 12;   // links shown per category on the overview

let cats = [], links = [], icons = {}, byCat = {}, q = '';

const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
// A title that is only an address gets a readable one: site + last part of the path.
function niceTitle(e) {
  const t = (e.title || '').trim();
  if (t && !/^https?:\/\//i.test(t)) return t;
  try {
    const u = new URL(e.url), last = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || '');
    return (last ? last.replace(/\.(pdf|html?)$/i, '').replace(/[-_+]+/g, ' ') + ' — ' : '') + u.hostname.replace(/^www\./, '');
  } catch { return t || e.url; }
}

function icon(e, big) {
  const h = (new URL(e.url).hostname || '').toLowerCase();
  const src = icons[h];
  if (src) return `<span class="ic img"><img src="${esc(src)}" alt="" loading="lazy" decoding="async" onerror="this.parentNode.classList.remove('img');this.parentNode.style.setProperty('--c','${COLORS[hash(e.host) % COLORS.length]}');this.parentNode.textContent='${esc((e.host[0] || '?').toUpperCase())}'"></span>`;
  return `<span class="ic" style="--c:${COLORS[hash(e.host) % COLORS.length]}">${esc((e.host.replace(/^(m|en|hr|fr)\./, '')[0] || '?').toUpperCase())}</span>`;
}

function mark(text, words) {
  let s = esc(text);
  if (!words.length) return s;
  const f = fold(text);
  // mark matches using positions in the folded text (same length as the original for these scripts)
  if (f.length !== text.length) return s;
  const hits = [];
  for (const w of words) { let i = f.indexOf(w); while (i >= 0) { hits.push([i, i + w.length]); i = f.indexOf(w, i + w.length); } }
  if (!hits.length) return s;
  hits.sort((a, b) => a[0] - b[0]);
  let out = '', at = 0;
  for (const [a, b] of hits) { if (a < at) continue; out += esc(text.slice(at, a)) + '<mark>' + esc(text.slice(a, b)) + '</mark>'; at = b; }
  return out + esc(text.slice(at));
}

const card = (e, words = []) =>
  `<a class="card" href="${esc(web(e.url))}" target="_blank" rel="noopener noreferrer" title="${esc(e.title + (e.folder ? '\nSaved in: ' + e.folder : ''))}">${icon(e)}<span class="t">${mark(e.title, words)}</span><span class="d">${esc(e.host)}${words.length ? ` <i>· ${esc(e.category)}</i>` : ''}</span></a>`;

const tile = e =>
  `<a class="tile" href="${esc(web(e.url))}" target="_blank" rel="noopener noreferrer" title="${esc(e.title)}">${icon(e)}<span>${esc(e.short)}</span></a>`;

// ---- page state lives in the address (#Music), so back/forward and saved links work ----
const current = () => decodeURIComponent(location.hash.slice(1)) || 'All';
function go(cat) {
  const h = cat === 'All' ? '' : '#' + encodeURIComponent(cat);
  if (location.hash !== h) history.pushState(null, '', h || location.pathname + location.search);
  q = ''; $('#q').value = '';
  render(); window.scrollTo({ top: 0 });
}
addEventListener('popstate', render);

function side(active) {
  const btn = (name, n) => `<button class="cat" type="button" data-cat="${esc(name)}" aria-current="${name === active}">${esc(name)}<b>${n}</b></button>`;
  let out = btn('All', links.length);
  let group = '';
  for (const c of cats) {
    const n = (byCat[c.name] || []).length;
    if (!n) continue;
    if (c.group !== group) { group = c.group; out += `<h3>${esc(group)}</h3>`; }
    out += btn(c.name, n);
  }
  $('#side').innerHTML = out;
  // on phones the categories are a sideways strip: keep the chosen one in view
  const on = $('#side [aria-current=true]');
  if (on && getComputedStyle($('#side')).display === 'flex') $('#side').scrollLeft = on.offsetLeft - 16;
}

function section(name, list, limit) {
  const more = limit && list.length > limit;
  return `<section><div class="sh"><h2>${esc(name)}<small>${list.length}</small></h2>${more ? `<button class="more" type="button" data-cat="${esc(name)}">Show all ${list.length} →</button>` : ''}</div>
    <div class="grid">${(more ? list.slice(0, limit) : list).map(e => card(e)).join('')}</div></section>`;
}

function render() {
  const active = current();
  side(q ? '' : active);
  const words = fold(q).split(/\s+/).filter(Boolean);
  let html = '';
  if (words.length) {
    const hits = links.filter(e => words.every(w => e.find.includes(w)));
    $('#tip').innerHTML = hits.length ? `${hits.length} found. <b>Enter</b> opens the first, <b>Esc</b> clears.` : 'Nothing found. <b>Esc</b> clears.';
    html = hits.length
      ? `<section><div class="sh"><h2>Results<small>${hits.length}</small></h2></div><div class="grid">${hits.slice(0, 300).map(e => card(e, words)).join('')}</div></section>`
      : `<div class="none"><b>No bookmark matches “${esc(q)}”.</b><br>Search looks in titles, website names, categories and the folders they were saved in.</div>`;
  } else {
    $('#tip').innerHTML = 'Press <b>/</b> to search, <b>Enter</b> to open the first result.';
    if (active === 'All') {
      for (const c of cats) if (c.group === 'Start' && (byCat[c.name] || []).length)
        html += `<h2 class="sl">${esc(c.name)}</h2><div class="start">${byCat[c.name].map(tile).join('')}</div>`;
      for (const c of cats) if (c.group !== 'Start' && (byCat[c.name] || []).length) html += section(c.name, byCat[c.name], PREVIEW);
    } else if (byCat[active]) {
      html = section(active, byCat[active], 0);
    } else {
      html = `<div class="none"><b>There is no category called “${esc(active)}”.</b></div>`;
    }
  }
  $('#main').innerHTML = html;
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-cat]');
  if (b) go(b.dataset.cat);
});
$('#q').addEventListener('input', () => { q = $('#q').value; render(); });
$('#q').addEventListener('keydown', e => {
  if (e.key === 'Enter') { const a = $('#main .card'); if (a && q.trim()) window.open(a.href, '_blank', 'noopener'); }
  if (e.key === 'Escape') { q = ''; $('#q').value = ''; render(); }
});
document.addEventListener('keydown', e => {
  if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) && !document.body.classList.contains('locked')) { e.preventDefault(); $('#q').focus(); }
});

function start(data) {
  cats = data.categories || [];
  icons = data.icons || {};
  links = (data.links || []).filter(e => e && e.url).map(e => {
    const h = host(e.url), title = niceTitle(e);
    return { ...e, title, host: h, category: e.category || 'Unsorted',
      short: e.name || title.split(/\s[-–|:•]\s|\s\(|:\s/)[0].slice(0, 40),
      find: fold([title, h, e.category, e.folder, e.note].join(' ')) };
  });
  byCat = {};
  for (const e of links) (byCat[e.category] ||= []).push(e);
  for (const name of Object.keys(byCat)) if (!cats.some(c => c.name === name)) cats.push({ name, group: 'Life' });
  const n = cats.filter(c => (byCat[c.name] || []).length).length;
  $('#count').textContent = `${links.length.toLocaleString('en')} links in ${n} categories.`;
  $('#foot').textContent = 'Private list: stored encrypted, opened only with the password.';
  document.body.classList.remove('locked'); $('#lock').hidden = true;
  // ?q=words opens with a search already typed (handy as a browser search shortcut)
  const pre = new URLSearchParams(location.search).get('q');
  if (pre) { q = pre; $('#q').value = pre; }
  render();
}

// ---- private list: bookmarks.enc.json is decrypted here with the password ----
const KEYSTORE = 'bookmarks.key';
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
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
