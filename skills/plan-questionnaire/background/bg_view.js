// ---- Background view ---------------------------------------------------
const SK = '__sketches__';
const paras = s => String(s || '').split(/\n{2,}/).map(p => '<p>' + esc(p.trim()) + '</p>').join('');
function topRight(S) {
  const q = byId[curId()];
  const sw = q && q.bg
    ? '<span class="vswitch" role="group" aria-label="View">' +
      '<button type="button" data-bg="close" aria-pressed="' + (view !== 'background') + '">question</button>' +
      '<button type="button" data-bg="open" aria-pressed="' + (view === 'background') + '">B background</button></span>'
    : '';
  const pend = S.pending ? '<span class="pend">+' + S.pending + ' may open</span>' : '';
  return sw || pend ? '<span class="topright">' + sw + pend + '</span>' : '';
}
function openBg() {
  const q = byId[curId()];
  if (!q || !q.bg) return;
  view = 'background'; fileFilter = 'all'; crOpen = {}; markOpened(q.id);
  persist(); renderAll(); window.scrollTo(0, 0);
}
function closeBg() { view = 'question'; renderAll(); window.scrollTo(0, 0); }

const startLine = p => { const n = parseInt(String((p && p.lines) || ''), 10); return isNaN(n) ? Infinity : n; };
function bgCards(q) {
  const out = [];
  q.bg.code.forEach((s, si) => {
    const parts = Array.isArray(s.parts) ? s.parts : [];
    if (s.kind === 'none' || !parts.length) { out.push({ s, p: null, pi: 0, total: 0, group: SK, si }); return; }
    parts.forEach((p, pi) => out.push({ s, p, pi, total: parts.length, group: s.kind === 'sketch' ? SK : (p.file || '(no file)'), si }));
  });
  return out;
}
function bgGroups(q) {
  const cards = bgCards(q), order = [];
  cards.forEach(c => { if (c.group !== SK && !order.includes(c.group)) order.push(c.group); });
  if (cards.some(c => c.group === SK)) order.push(SK);
  return order.map(g => {
    const items = cards.filter(c => c.group === g);
    if (g !== SK) items.sort((a, b) => startLine(a.p) - startLine(b.p) || a.si - b.si);
    return { key: g, items };
  });
}
// ---- code: one panel per file at its real line numbers; the excerpts are the visible lines
let crOpen = {}, crAll = [];
const rng = (a, b) => a === b ? String(a) : a + '–' + b;
const lineRange = p => { const [a, b] = String(p.lines).split('-').map(Number); return [a, b || a]; };
const fileLines = (q, file) => { const f = (q.bg.files || []).concat(DATA.files || []).find(x => x.file === file); return f ? f.lines : null; };
function hintText(c) {
  const s = c.s, title = s.title ? esc(s.title) + '.' : '';
  if (c.pi > 0) return [title, '(continued)'].filter(Boolean).join(' ');
  const tag = s.kind === 'existing' ? '' : '(' + (s.option ? 'option ' + esc(s.option) + ', ' : '') + (s.kind === 'sketch' ? 'sketch' : 'no code') + ')';
  const ctx = c.p && c.p.context ? ' · ' + esc(c.p.context) : '';
  return [title, tag, esc(s.reason)].filter(Boolean).join(' ') + ctx;
}
function hintHtml(c) {
  const s = c.s;
  return '<div class="hint' + (s.kind === 'existing' ? '' : ' sk') + '"><span class="g">#' + s.n + '</span><span class="tx">' + hintText(c) + '</span>' +
    (c.p ? '<button type="button" class="xcopy" data-copy="' + s.n + ':' + c.pi + '">copy</button>' : '') + '</div>';
}
const codeRows = (lines, first) => lines.map((h, i) => '<div class="ln"><span class="g">' + (first == null ? '' : first + i) + '</span><span class="c">' + h + '</span></div>').join('');
const noteRow = s => '<div class="nt"><span class="tx">' + esc(s.note) + '</span></div>';
function hiddenRows(q, file, a, b) {
  const text = fileLines(q, file);
  if (!text) return '<div class="miss"><span class="tx">Lines ' + (b == null ? 'from ' + a + ' on' : rng(a, b)) + ' are not in this example\'s data. With the file text included, they would appear here.</span></div>';
  const chunk = text.slice(a - 1, b == null ? text.length : b).join('\n');
  return codeRows(splitLines(hlLib(chunk, file) || hlSpec(chunk)), a);
}
function gapRow(q, file, a, b) {
  const end = b == null, id = file + '|' + a + '-' + (end ? 'end' : b), on = !!crOpen[id];
  crAll.push(id);
  return '<button type="button" class="cr' + (on ? ' on' : '') + '" data-cr="' + escCode(id) + '" aria-expanded="' + on + '"><span class="g">' + (on ? '−' : end ? '↓' : '↕') + '</span><span class="tx">' +
    (on ? 'collapse ' : '') + (end ? 'rest of file hidden · from line ' + a : (b - a + 1) + ' lines hidden · ' + rng(a, b)) + '</span></button>' + (on ? hiddenRows(q, file, a, b) : '');
}
// one excerpt part: its hint line, its code lines, and the snippet's note after the last part
const partHtml = (c, first) => '<div class="part" id="snip-' + c.s.n + '-' + c.pi + '">' + hintHtml(c) + (c.p ? codeRows(splitLines(codeHtml(c.p)), first) : '') +
  (c.s.note && c.pi === c.total - 1 ? noteRow(c.s) : '') + '</div>';
function filePanel(q, g) {
  const file = g.key, text = fileLines(q, file), i = file.lastIndexOf('/');
  const shown = new Set(); let loose = 0;
  g.items.forEach(c => { if (!c.p) return; if (c.p.lines) { const [a, b] = lineRange(c.p); for (let n = a; n <= b; n++) shown.add(n); } else loose += String(c.p.code).split('\n').length; });
  let rows = '', prevEnd = null;
  g.items.forEach(c => {
    const p = c.p;
    let a = null, b = null;
    if (p && p.lines) [a, b] = lineRange(p);
    if (a != null) {
      if (prevEnd == null) { if (a > 1) rows += gapRow(q, file, 1, a - 1); }
      else if (a > prevEnd + 1) rows += gapRow(q, file, prevEnd + 1, a - 1);
    }
    rows += partHtml(c, a);
    if (b != null) prevEnd = prevEnd == null ? b : Math.max(prevEnd, b);
  });
  if (prevEnd != null && (!text || prevEnd < text.length)) rows += gapRow(q, file, prevEnd + 1, null);
  return '<section class="fpanel"><div class="fhead"><span class="fp"><span class="dir">' + escCode(file.slice(0, i + 1)) + '</span><span class="fn">' + escCode(file.slice(i + 1)) + '</span></span>' +
    '<span class="fmeta">' + (shown.size + loose) + ' lines shown · ' + g.items.length + ' excerpt' + (g.items.length > 1 ? 's' : '') + '</span></div>' +
    '<div class="fbody"><div class="finner">' + rows + '</div></div></section>';
}
function sketchPanel(q, g) {
  const rows = g.items.map(c => partHtml(c, null)).join('');
  return '<section class="fpanel sk"><div class="fhead"><span class="fp">sketches · not existing code</span></div><div class="fbody"><div class="finner">' + rows + '</div></div></section>';
}
function partText(s, p) {
  const head = s.kind === 'sketch' ? '// #' + s.n + ' sketch, not existing code' : '// #' + s.n + ' ' + (p.file || '') + (p.lines ? ':' + p.lines : '');
  return head + '\n' + p.code;
}
function bgCopyAllText(q) {
  const chunks = [];
  q.bg.code.forEach(s => (s.parts || []).forEach(p => chunks.push(partText(s, p))));
  return chunks.join('\n\n');
}
// ---- terms: marked in the question text, explained in a tooltip on request
function markOpened(id) {
  if (!opened[id] || typeof opened[id] !== 'object') opened[id] = { terms: [] };
}
function markTerm(qid, term) {
  markOpened(qid);
  if (!opened[qid].terms.includes(term)) opened[qid].terms.push(term);
}
const openedLine = id => opened[id] ? '  opened: background' + ((opened[id].terms || []).map(t => ', term: ' + strip(t)).join('')) : null;
const termShort = t => t.short || (String(t.definition).match(/^[\s\S]*?[.!?](?=\s|$)/) || [t.definition])[0];
const spans = s => String(s || '').split(/\n{2,}/).filter(x => x.trim()).map(p => '<span class="tp">' + esc(p.trim()) + '</span>').join('');
function ttHtml(t, i) {
  const short = termShort(t), def = String(t.definition || '').trim();
  const more = !!t.example || (def && def !== String(short).trim());
  return '<span class="tt" id="tt-' + i + '" role="tooltip" hidden><span class="tt-box"><span class="tt-h"><span class="tt-name">' + esc(t.term) + '</span>' +
    '<button type="button" class="tt-esc" data-tt-esc>esc</button></span><span class="tt-s">' + esc(short) + '</span>' +
    (more ? '<span class="tt-m" hidden>' + spans(def) + (t.example ? '<span class="tp ex">' + esc(t.example) + '</span>' : '') + '</span>' +
      '<button type="button" class="tt-more" data-tt-more>+ more</button>' : '') + '</span></span>';
}
const twHtml = (q, i, text) => '<span class="tw" data-tw="' + i + '"><span class="mk" tabindex="0" role="button" aria-expanded="false" aria-describedby="tt-' + i + '">' + esc(text) + '</span>' + ttHtml(q.bg.terms[i], i) + '</span>';
// mark the first occurrence of each term in the question; of two overlapping marks the longer wins; the rest go to the fallback line
function questionHtml(q) {
  const text = q.question, terms = q.bg.terms, low = text.toLowerCase(), cand = [];
  terms.forEach((t, i) => { const m = String(t.match || t.term).toLowerCase(), s = m ? low.indexOf(m) : -1; if (s >= 0) cand.push({ i, s, e: s + m.length }); });
  cand.sort((a, b) => (b.e - b.s) - (a.e - a.s) || a.s - b.s);
  const keep = [];
  cand.forEach(c => { if (!keep.some(o => c.s < o.e && o.s < c.e)) keep.push(c); });
  keep.sort((a, b) => a.s - b.s);
  let html = '', pos = 0;
  keep.forEach(o => { html += esc(text.slice(pos, o.s)) + twHtml(q, o.i, text.slice(o.s, o.e)); pos = o.e; });
  html += esc(text.slice(pos));
  const done = new Set(keep.map(o => o.i)), rest = terms.map((_, i) => i).filter(i => !done.has(i));
  return '<section class="bg-block"><h3>Question</h3><h2 class="bg-q">' + html + '</h2>' +
    (keep.length ? '<p class="tw-hint">hover or tab to a dotted word · click to pin · esc to close</p>' : '') +
    (rest.length ? '<p class="tw-hint">also explained: ' + rest.map((i, k) => (k ? ' · ' : '') + twHtml(q, i, terms[i].term)).join('') + '</p>' : '') + '</section>';
}
let tip = null, tipGuard = false;   // tip: { i, pinned, more }
const twEl = i => document.querySelector('.tw[data-tw="' + i + '"]');
function placeTip(w) {
  const tt = w.querySelector('.tt');
  tt.classList.remove('up'); tt.style.left = '0px';
  const r = tt.getBoundingClientRect(), wr = w.getBoundingClientRect();
  if (r.bottom > innerHeight - 8 && wr.top > r.height + 8) tt.classList.add('up');
  const r2 = tt.getBoundingClientRect(); let left = 0;
  if (r2.right > innerWidth - 8) left = -(r2.right - (innerWidth - 8));
  if (r2.left + left < 8) left = 8 - r2.left;
  tt.style.left = left + 'px';
}
function paintTip(w) {
  const tt = w.querySelector('.tt'), m = w.querySelector('.tt-m'), mb = w.querySelector('.tt-more');
  tt.hidden = false; tt.classList.toggle('pin', tip.pinned); tt.classList.toggle('more', tip.more);
  w.classList.add('open'); w.querySelector('.mk').setAttribute('aria-expanded', 'true');
  if (m) m.hidden = !tip.more;
  if (mb) mb.textContent = tip.more ? '− less' : '+ more';
  placeTip(w);
}
function showTip(q, i, pinned) {
  const same = tip && tip.i === i;
  if (tip && !same) hideTip();
  const w = twEl(i);
  if (!w) return;
  tip = { i, pinned: !!pinned || (same && tip.pinned), more: same ? tip.more : false };
  paintTip(w);
  if (!same) { markTerm(q.id, q.bg.terms[i].term); persist(); }
}
function hideTip(refocus) {
  if (!tip) return;
  const w = twEl(tip.i); tip = null;
  if (!w) return;
  const tt = w.querySelector('.tt'), m = w.querySelector('.tt-m');
  tt.hidden = true; tt.classList.remove('pin', 'more', 'up'); if (m) m.hidden = true;
  w.classList.remove('open'); w.querySelector('.mk').setAttribute('aria-expanded', 'false');
  if (refocus) { tipGuard = true; w.querySelector('.mk').focus(); tipGuard = false; }
}
const tipEsc = () => { if (!tip) return false; hideTip(true); return true; };
function togglePin(q, i) { if (tip && tip.i === i && tip.pinned) hideTip(); else showTip(q, i, true); }
const inTw = e => e.target && e.target.closest ? e.target.closest('.tw') : null;
document.addEventListener('mouseover', e => {
  const w = inTw(e); if (!w || view !== 'background') return;
  const i = Number(w.dataset.tw);
  if ((tip && tip.pinned && tip.i !== i) || (tip && tip.i === i)) return;
  showTip(byId[curId()], i, false);
});
document.addEventListener('mouseout', e => {
  const w = inTw(e);
  if (!w || !tip || tip.pinned || Number(w.dataset.tw) !== tip.i || w.contains(e.relatedTarget)) return;
  hideTip();
});
document.addEventListener('focusin', e => {
  const w = inTw(e); if (!w || tipGuard || view !== 'background') return;
  const i = Number(w.dataset.tw);
  if (!tip || tip.i !== i) showTip(byId[curId()], i, false);
});
document.addEventListener('focusout', e => {
  const w = inTw(e);
  if (!w || !tip || tip.pinned || Number(w.dataset.tw) !== tip.i || w.contains(e.relatedTarget)) return;
  hideTip();
});
document.addEventListener('keydown', e => {
  if (view !== 'background' || !e.target.classList || !e.target.classList.contains('mk')) return;
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); togglePin(byId[curId()], Number(e.target.closest('.tw').dataset.tw)); }
});
document.addEventListener('click', e => {
  if (view !== 'background') return;
  const w = inTw(e), q = byId[curId()];
  if (!w) { hideTip(); return; }
  const i = Number(w.dataset.tw);
  if (e.target.closest('.mk')) togglePin(q, i);
  else if (e.target.closest('[data-tt-esc]')) hideTip(true);
  else if (e.target.closest('[data-tt-more]')) { showTip(q, i, true); tip.more = !tip.more; tip.pinned = true; paintTip(w); }
});
function viewBackground(q) {
  const b = q.bg;
  tip = null;
  const why = b.why ? '<section class="bg-block"><h3>Why this is asked</h3>' + paras(b.why) + '</section>' : '';
  let code = '';
  if (b.code.length) {
    const groups = bgGroups(q), total = groups.reduce((n, g) => n + g.items.length, 0);
    const active = groups.some(g => g.key === fileFilter) ? fileFilter : 'all';
    const list = groups.length > 1
      ? '<nav class="filelist" aria-label="Files">' +
        '<button type="button" data-file="all" aria-pressed="' + (active === 'all') + '"><span class="p">all</span><span class="c">' + total + '</span></button>' +
        groups.map(g => '<button type="button"' + (g.key === SK ? ' class="sk"' : '') + ' data-file="' + escCode(g.key) + '" aria-pressed="' + (active === g.key) + '"><span class="p">' +
          (g.key === SK ? 'sketches' : escCode(g.key)) + '</span><span class="c">' + g.items.length + '</span></button>').join('') + '</nav>'
      : '';
    crAll = [];
    const body = groups.filter(g => active === 'all' || g.key === active).map(g => g.key === SK ? sketchPanel(q, g) : filePanel(q, g)).join('');
    const allOpen = crAll.length > 0 && crAll.every(id => crOpen[id]);
    code = '<div class="bg-code"><div class="code-head"><span class="t"' + (DATA.codeRevision ? ' title="Code as of commit ' + esc(DATA.codeRevision) + '"' : '') + '>Code · ' + total + ' excerpt' + (total > 1 ? 's' : '') + '</span>' +
      '<span class="code-btns">' + (crAll.length ? '<button type="button" class="btn-all" data-cr-all="1">' + (allOpen ? 'collapse hidden lines' : 'expand hidden lines') + '</button>' : '') +
      (b.code.some(s => (s.parts || []).length) ? '<button type="button" class="btn-all" data-copyall="1">copy all</button>' : '') + '</span></div>' +
      '<div class="codewrap">' + list + '<div class="groups">' + body + '</div></div></div>';
  }
  return '<div class="stack bg">' +
    questionHtml(q) + why + code + '</div>';
}
function flash(btn, text) {
  const old = btn.dataset.label || btn.textContent;
  btn.dataset.label = old; btn.textContent = text;
  clearTimeout(btn._t); btn._t = setTimeout(() => { btn.textContent = old; }, 1500);
}
function copyText(text, btn) {
  const done = () => flash(btn, 'copied');
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, () => { fallbackCopy(text); done(); });
  else { fallbackCopy(text); done(); }
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-cr],[data-cr-all],[data-bg],[data-file],[data-copy],[data-copyall]');
  if (!t) return;
  const q = byId[curId()];
  if (t.dataset.cr !== undefined) { crOpen[t.dataset.cr] = !crOpen[t.dataset.cr]; renderMain(); const b = [...document.querySelectorAll('[data-cr]')].find(x => x.dataset.cr === t.dataset.cr); if (b) b.focus(); }
  else if (t.dataset.crAll !== undefined) { const open = !crAll.every(id => crOpen[id]); crAll.forEach(id => { crOpen[id] = open; }); renderMain(); const b = document.querySelector('[data-cr-all]'); if (b) b.focus(); }
  else if (t.dataset.bg === 'open') openBg();
  else if (t.dataset.bg === 'close') { if (view === 'background') closeBg(); }
  else if (t.dataset.file !== undefined) { fileFilter = t.dataset.file; renderMain(); }
  else if (t.dataset.copy && q) {
    const [n, pi] = t.dataset.copy.split(':').map(Number);
    const s = q.bg.code.find(x => x.n === n), p = s && s.parts[pi];
    if (p) copyText(p.code, t);
  } else if (t.dataset.copyall !== undefined && q) copyText(bgCopyAllText(q), t);
});
