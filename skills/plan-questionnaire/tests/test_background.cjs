// Browser test of the Background view. Usage: PLAYWRIGHT=<path to playwright-core> OUT=<dir for screenshots> node test_background.cjs <example.html> <full.html> <plain-old.html> <plain-new.html> <example-without-file-text.html> <terms-fixture.html>
// example.html is built from fixtures/example.json with --repo (so file text is embedded); the last page is the same without file text (--no-files). The last page is fixtures/terms.json built. full.html is the 21-question GH13 page (its checks are GH13-specific). The plain pages are fixtures/plain.json built by the old and the new build.py.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright-core');
const fs = require('fs');
const path = require('path'); const A = process.argv.slice(2), W = '', T = process.env.OUT || '.', EX = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/example.json'), 'utf8')).questions;
const res = []; const ok = (n, c, x) => res.push((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  -> ' + x));
const rgb = h => { const n = parseInt(h.slice(1), 16); return 'rgb(' + (n >> 16) + ', ' + ((n >> 8) & 255) + ', ' + (n & 255) + ')'; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1200, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto('file://' + A[0]); await pg.waitForSelector('h1');
  const css = (sel, props, nth = 0) => pg.evaluate(([sel, props, nth]) => { const e = document.querySelectorAll(sel)[nth]; if (!e) return null; const c = getComputedStyle(e); const o = {}; props.forEach(p => o[p] = c[p]); return o; }, [sel, props, nth]);
  const txt = sel => pg.evaluate(s => { const e = document.querySelector(s); return e ? e.textContent.trim() : null; }, sel);
  let c;
  // ---- question page
  ok('footer hint', (await txt('footer .keys')).includes('B background'));
  const pills = await pg.evaluate(() => [...document.querySelectorAll('.vswitch button')].map(b => { const c = getComputedStyle(b); return { t: b.textContent, fs: c.fontSize, bw: c.borderTopWidth, bc: c.borderTopColor, on: b.getAttribute('aria-pressed') }; }));
  ok('pills', pills.length === 2 && pills[0].t === 'question' && pills[1].t === 'B background' && pills[0].on === 'true' && pills[0].bc === rgb('#7fd6a0') && pills[1].bc === rgb('#2c2c2c') && pills.every(p => p.fs === '12.5px' && p.bw === '1px'), JSON.stringify(pills));
  ok('pills are on the progress row', await pg.evaluate(() => !!document.querySelector('#progress .vswitch')));
  // ---- background view
  await pg.keyboard.press('2'); await pg.keyboard.press('Enter'.length ? 'b' : 'b');
  const bg = await pg.evaluate(() => !!document.querySelector('.bg-q'));
  ok('B opens background', bg);
  c = await css('.bg-q', ['fontSize', 'color']); ok('question repeated 19px #cfcfcf', c.fontSize === '19px' && c.color === rgb('#cfcfcf'), JSON.stringify(c));
  ok('question text repeated exactly', (await pg.evaluate(() => { const c = document.querySelector('.bg-q').cloneNode(true); c.querySelectorAll('.tt').forEach(x => x.remove()); return c.textContent; })) === EX[0].question);
  c = await css('.bg-block h3', ['fontSize', 'color', 'fontFamily']); ok('section heading mono 13px #7fd6a0', c.fontSize === '13px' && c.color === rgb('#7fd6a0') && /mono/i.test(c.fontFamily), JSON.stringify(c));
  ok('section order: Question, Why this is asked (no Terms section)', await pg.evaluate(() => [...document.querySelectorAll('.bg-block h3')].map(h => h.textContent).join('|') === 'Question|Why this is asked' && !document.querySelector('.trow, .thead, .tgl')));
  ok('no intro line', await pg.evaluate(() => !/Background for this question/.test(document.body.textContent)));
  ok('question heading sits above the question text', await pg.evaluate(() => document.querySelector('.bg-q').previousElementSibling.textContent === 'Question'));
  c = await css('.bg-code', ['borderTopWidth', 'borderTopColor', 'paddingTop']); ok('rule above code', c.borderTopWidth === '1px' && c.borderTopColor === rgb('#1a1a1a') && c.paddingTop === '18px', JSON.stringify(c));
  const src = EX[0].background.code; const parts = src.reduce((n, s) => n + s.parts.length, 0) + src.filter(s => s.kind === 'none').length;
  ok('code header count', (await txt('.code-head .t')) === 'Code · ' + parts + ' excerpts', await txt('.code-head .t'));
  c = await css('.code-head .t', ['fontSize', 'color']); ok('code header style', c.fontSize === '13px' && c.color === rgb('#7fd6a0'));
  c = await css('.btn-all', ['fontSize', 'color', 'borderTopColor', 'borderRadius']); ok('copy all style', c.fontSize === '12px' && c.color === rgb('#8a8a8a') && c.borderTopColor === rgb('#2e2e2e') && c.borderRadius === '5px', JSON.stringify(c));
  // layout
  const lay = await pg.evaluate(() => { const w = document.querySelector('.codewrap'), l = document.querySelector('.filelist'), g = document.querySelector('.groups'); const cw = getComputedStyle(w), cl = getComputedStyle(l), cg = getComputedStyle(g);
    return { gap: cw.columnGap, wrap: cw.flexWrap, lg: cl.flex, lmax: cl.maxWidth, lpos: cl.position, ltop: cl.top, gg: cg.flex, ggap: cg.rowGap, lw: l.getBoundingClientRect().width }; });
  ok('layout flex values', lay.gap === '24px' && lay.wrap === 'wrap' && lay.lg === '1 1 220px' && lay.lmax === '280px' && lay.lpos === 'sticky' && lay.gg === '999 1 480px' && lay.ggap === '16px' && lay.lw <= 280.5, JSON.stringify(lay));
  const files = await pg.evaluate(() => [...document.querySelectorAll('.filelist button .p')].map(e => e.textContent));
  ok('file list order', JSON.stringify(files) === JSON.stringify(['all', 'public/examples/demo-groups.json', 'src/lib/collapseFlow.ts', 'src/lib/flowNormalizer.ts', 'src/App.tsx', 'server/lib/gallery.ts', 'sketches']), JSON.stringify(files));
  const rows = await pg.evaluate(() => [...document.querySelectorAll('.filelist button')].map(b => { const c = getComputedStyle(b); return { pad: c.padding, r: c.borderRadius, col: c.color, bg: c.backgroundColor, cnt: getComputedStyle(b.querySelector('.c')).color, on: b.getAttribute('aria-pressed') }; }));
  ok('file rows: padding/radius/colours', rows.every(r => r.pad === '6px 8px' && r.r === '5px' && r.cnt === rgb('#6a6a6a')) && rows[0].col === rgb('#ececec') && rows[0].bg === rgb('#1a1a1a') && rows[1].col === rgb('#a8a8a8') && rows[6].col === rgb('#b9a6e8'), JSON.stringify(rows));
  await pg.hover('.filelist button:nth-child(2)'); c = await css('.filelist button:nth-child(2)', ['backgroundColor']); ok('file row hover #151515', c.backgroundColor === rgb('#151515'), c.backgroundColor); await pg.mouse.move(0, 0);
  // ---- whole-file panels
  const panels = await pg.evaluate(() => [...document.querySelectorAll('.fpanel')].map(f => { const c = getComputedStyle(f), h = getComputedStyle(f.querySelector('.fhead')), d = f.querySelector('.dir'), n = f.querySelector('.fn'), mt = f.querySelector('.fmeta'), fb = getComputedStyle(f.querySelector('.fbody')), fi = getComputedStyle(f.querySelector('.finner'));
    return { sk: f.classList.contains('sk'), title: f.querySelector('.fp').textContent, bw: c.borderTopWidth + ' ' + c.borderTopStyle + ' ' + c.borderTopColor, r: c.borderRadius, hp: h.padding, hbg: h.backgroundColor, hb: h.borderBottomWidth + ' ' + h.borderBottomColor, hfs: h.fontSize, hff: h.fontFamily, dir: d && getComputedStyle(d).color, fn: n && getComputedStyle(n).color, dirT: d && d.textContent, fnT: n && n.textContent, meta: mt && mt.textContent, mc: mt && getComputedStyle(mt).color, mfs: mt && getComputedStyle(mt).fontSize,
      bbg: fb.backgroundColor, box: fb.overflowX, bpb: fb.paddingBottom, inMin: fi.minWidth, nCr: f.querySelectorAll('.cr').length, nHint: f.querySelectorAll('.hint').length }; }));
  ok('one panel per file in order of first appearance, then sketches', panels.length === 6 && JSON.stringify(panels.slice(0, 5).map(x => x.dirT + x.fnT)) === JSON.stringify(['public/examples/demo-groups.json', 'src/lib/collapseFlow.ts', 'src/lib/flowNormalizer.ts', 'src/App.tsx', 'server/lib/gallery.ts']) && panels[5].sk, JSON.stringify(panels.map(x => x.title)));
  ok('panels are 16px apart, 1px #262626 border, radius 8px', (await css('.groups', ['rowGap'])).rowGap === '16px' && panels.slice(0, 5).every(x => x.bw === '1px solid ' + rgb('#262626') && x.r === '8px'), JSON.stringify(panels[0]));
  ok('file header: mono 13px, padding 9px 14px, #141414, 1px #222 rule', panels.slice(0, 5).every(x => x.hfs === '13px' && /mono/i.test(x.hff) && x.hp === '9px 14px' && x.hbg === rgb('#141414') && x.hb === '1px ' + rgb('#222222')), JSON.stringify(panels[1]));
  ok('file header: directory #6a6a6a, name #ececec, right side "N lines shown · M excerpts" #5e5e5e 12px', panels[1].dir === rgb('#6a6a6a') && panels[1].fn === rgb('#ececec') && panels[1].dirT === 'src/lib/' && panels[1].fnT === 'collapseFlow.ts' && panels[1].meta === '52 lines shown · 4 excerpts' && panels[1].mc === rgb('#5e5e5e') && panels[1].mfs === '12px' && panels[0].meta === '3 lines shown · 1 excerpt', JSON.stringify([panels[1], panels[0].meta]));
  ok('body: #0f0f0f, scrolls sideways as a whole (inner min-width max-content), 6px bottom padding', panels[1].bbg === rgb('#0f0f0f') && panels[1].box === 'auto' && panels[1].inMin === 'max-content' && panels[1].bpb === '6px', JSON.stringify(panels[1]));
  const seq = await pg.evaluate(() => [...document.querySelectorAll('.fpanel')][1].querySelector('.finner').children.length && [...[...document.querySelectorAll('.fpanel')][1].querySelector('.finner').children].map(e => e.classList.contains('cr') ? 'cr:' + e.querySelector('.tx').textContent : 'part:' + e.id));
  ok('rows in line order with a collapsed row for every gap, the start and the end', JSON.stringify(seq) === JSON.stringify(['cr:23 lines hidden · 1–23', 'part:snip-2-0', 'cr:11 lines hidden · 27–37', 'part:snip-2-1', 'cr:73 lines hidden · 55–127', 'part:snip-5-0', 'cr:133 lines hidden · 151–283', 'part:snip-4-0', 'cr:rest of file hidden · from line 293']), JSON.stringify(seq));
  ok('no collapsed rows around an excerpt without lines; no line numbers', panels[0].nCr === 0 && await pg.evaluate(() => [...document.querySelectorAll('.fpanel')][0].querySelectorAll('.ln .g').length > 0 && [...document.querySelectorAll('.fpanel')][0].querySelectorAll('.ln .g').length === [...document.querySelectorAll('.fpanel')][0].querySelectorAll('.ln .g:empty').length));
  const ln = await pg.evaluate(() => { const r = document.querySelector('#snip-2-1 .ln'), g = r.querySelector('.g'), c = r.querySelector('.c'), gs = getComputedStyle(g), cs = getComputedStyle(c);
    return { gw: g.getBoundingClientRect().width, gfs: gs.fontSize, gc: gs.color, ga: gs.textAlign, gpr: gs.paddingRight, gsel: gs.userSelect, cfs: cs.fontSize, clh: cs.lineHeight, cc: cs.color, cws: cs.whiteSpace, cpr: cs.paddingRight, nums: [...document.querySelectorAll('#snip-2-1 .ln .g')].map(x => x.textContent).join(','), bb: getComputedStyle(r).borderBottomWidth };
  });
  ok('line numbers: 48px gutter, mono 12px #4a4a4a, right aligned, 12px padding, not selectable, real numbers', ln.gw === 48 && ln.gfs === '12px' && ln.gc === rgb('#4a4a4a') && ln.ga === 'right' && ln.gpr === '12px' && ln.gsel === 'none' && ln.nums === '38,39,40,41,42,43,44,45,46,47,48', JSON.stringify(ln));
  ok('code lines: mono 12.5px / 1.6, #d4d4d4, pre, 16px right padding, no borders', ln.cfs === '12.5px' && ln.clh === '20px' && ln.cc === rgb('#d4d4d4') && ln.cws === 'pre' && ln.cpr === '16px' && ln.bb === '0px', JSON.stringify(ln));
  const hints = await pg.evaluate(() => { const h = id => { const e = document.querySelector('#' + id + ' .hint'), t = e.querySelector('.tx'), g = e.querySelector('.g'), cs = getComputedStyle(t); return { gut: g.textContent, gc: getComputedStyle(g).color, ga: getComputedStyle(g).textAlign, text: t.textContent, fs: cs.fontSize, lh: cs.lineHeight, c: cs.color, ws: cs.whiteSpace, pt: getComputedStyle(e).paddingTop, bg: getComputedStyle(e).backgroundColor, bd: getComputedStyle(e).borderTopWidth, mw: cs.maxWidth, first: e === e.parentElement.firstElementChild }; }; return { a: h('snip-2-0'), b: h('snip-2-1'), s: h('snip-7-0'), n: h('snip-9-0') }; });
  ok('hint line: above the code, #n in the gutter, mono 12px / 1.6, muted green, wraps, 10px top padding, no box', hints.a.first && hints.a.gut === '#2' && hints.a.gc === rgb('#7fd6a0') && hints.a.ga === 'right' && hints.a.fs === '12px' && hints.a.lh === '19.2px' && hints.a.c === rgb('#7fa58c') && hints.a.ws === 'normal' && hints.a.pt === '10px' && hints.a.bg === 'rgba(0, 0, 0, 0)' && hints.a.bd === '0px' && parseInt(hints.a.mw) <= 640, JSON.stringify(hints.a));
  ok('hint text: "Title. reason", later parts "Title. (continued)"', hints.a.text === 'Where the folded box comes from. Built from the container each time, never read from the file.' && hints.b.text === 'Where the folded box comes from. (continued)', hints.a.text + ' | ' + hints.b.text);
  const nts = await pg.evaluate(() => [...document.querySelectorAll('.nt')].map(n => { const t = n.querySelector('.tx'), cs = getComputedStyle(t); return { id: n.parentElement.id, pl: getComputedStyle(n).paddingLeft, fs: cs.fontSize, lh: cs.lineHeight, c: cs.color, ff: cs.fontFamily, last: n === n.parentElement.lastElementChild }; }));
  ok('notes: 4, after the last part of their snippet, 60px left padding, sans 13.5px / 1.55, #9a9a9a', nts.length === 4 && JSON.stringify(nts.map(n => n.id)) === JSON.stringify(['snip-1-0', 'snip-3-0', 'snip-7-0', 'snip-8-0']) && nts.every(n => n.last && n.pl === '60px' && n.fs === '13.5px' && n.lh === '20.925px' && n.c === rgb('#9a9a9a') && !/mono/i.test(n.ff)), JSON.stringify(nts));
  // ---- collapsed rows
  const cr = await pg.evaluate(() => { const r = document.querySelector('.cr'), cs = getComputedStyle(r); return { w: r.getBoundingClientRect().width, fw: document.querySelector('.finner').getBoundingClientRect().width, bt: cs.borderTopWidth + ' ' + cs.borderTopStyle + ' ' + cs.borderTopColor, bb: cs.borderBottomWidth + ' ' + cs.borderBottomStyle + ' ' + cs.borderBottomColor, fs: cs.fontSize, lh: cs.lineHeight, c: cs.color, gw: r.querySelector('.g').getBoundingClientRect().width, icon: r.querySelector('.g').textContent, exp: r.getAttribute('aria-expanded') }; });
  ok('collapsed row: full width, 48px gutter, dashed 1px #1f1f1f top and bottom, mono 12px / 2, #5e5e5e, icon ↕', cr.w >= cr.fw - 1 && cr.gw === 48 && cr.bt === '1px dashed ' + rgb('#1f1f1f') && cr.bb === '1px dashed ' + rgb('#1f1f1f') && cr.fs === '12px' && cr.lh === '24px' && cr.c === rgb('#5e5e5e') && cr.icon === '↕' && cr.exp === 'false', JSON.stringify(cr));
  ok('collapsed row: the end of the file uses ↓', await pg.evaluate(() => [...document.querySelectorAll('.fpanel')][1].querySelector('.finner').lastElementChild.querySelector('.g').textContent === '↓'));
  await pg.hover('.cr'); ok('collapsed row hover #121212', (await css('.cr', ['backgroundColor'])).backgroundColor === rgb('#121212')); await pg.mouse.move(0, 0);
  await pg.locator('.fpanel').nth(1).locator('.cr').first().click();
  const op = await pg.evaluate(() => { const f = [...document.querySelectorAll('.fpanel')][1], r = f.querySelector('.cr'), next = r.nextElementSibling; const rows = []; let e = r.nextElementSibling; while (e && e.classList.contains('ln')) { rows.push(e.querySelector('.g').textContent + '|' + e.querySelector('.c').textContent); e = e.nextElementSibling; } return { label: r.querySelector('.tx').textContent, icon: r.querySelector('.g').textContent, exp: r.getAttribute('aria-expanded'), n: rows.length, first: rows[0], last: rows[rows.length - 1], second: f.querySelectorAll('.cr.on').length }; });
  ok('opening a collapsed row: "collapse …", − icon, the hidden lines with their numbers', op.label === 'collapse 23 lines hidden · 1–23' && op.icon === '−' && op.exp === 'true' && op.n === 23 && op.first.startsWith('1|') && op.last.startsWith('23|') && op.second === 1, JSON.stringify(op));
  await pg.locator('.fpanel').nth(1).locator('.cr').first().click(); ok('clicking again collapses it', await pg.evaluate(() => document.querySelectorAll('.cr.on').length === 0));
  await pg.click('.btn-all[data-cr-all]'); const allOn = await pg.evaluate(() => ({ on: document.querySelectorAll('.cr.on').length, all: document.querySelectorAll('.cr').length, label: document.querySelector('[data-cr-all]').textContent }));
  ok('"expand hidden lines" opens every collapsed row in every file', allOn.on === allOn.all && allOn.all === 11 && allOn.label === 'collapse hidden lines', JSON.stringify(allOn));
  await pg.click('.btn-all[data-cr-all]'); ok('"collapse hidden lines" closes them all', await pg.evaluate(() => document.querySelectorAll('.cr.on').length === 0 && document.querySelector('[data-cr-all]').textContent === 'expand hidden lines'));
  // ---- sketches
  const skp = await pg.evaluate(() => { const f = document.querySelector('.fpanel.sk'), cs = getComputedStyle(f), fb = getComputedStyle(f.querySelector('.fbody')); return { bw: cs.borderTopWidth + ' ' + cs.borderTopStyle + ' ' + cs.borderTopColor, t: f.querySelector('.fp').textContent, tc: getComputedStyle(f.querySelector('.fp')).color, bg: fb.backgroundImage, nCr: f.querySelectorAll('.cr').length, gutters: [...f.querySelectorAll('.ln .g')].every(g => g.textContent === ''), none: f.querySelector('#snip-9-0').children.length, noneText: f.querySelector('#snip-9-0 .tx').textContent, gc: getComputedStyle(f.querySelector('#snip-7-0 .hint .g')).color, hint: f.querySelector('#snip-7-0 .hint .tx').textContent }; });
  ok('sketch panel: dashed 1px #4e4570, title #b9a6e8, striped body, no collapsed rows, no line numbers', skp.bw === '1px dashed ' + rgb('#4e4570') && skp.t === 'sketches · not existing code' && skp.tc === rgb('#b9a6e8') && /repeating-linear-gradient/.test(skp.bg) && skp.nCr === 0 && skp.gutters, JSON.stringify(skp));
  ok('sketch hint: #n violet, "Title. (option A, sketch) reason"; a none item is only its hint line', skp.gc === rgb('#b9a6e8') && skp.hint === 'Move the container. (option A, sketch) The user drags the folded box 100 right and 50 down, so it sits at (775, 457):' && skp.none === 1 && skp.noneText === "Folded groups don't drag. (option C, no code) No code. Folded boxes ignore the drag.", JSON.stringify(skp));

  // highlighting
  const hlr = await pg.evaluate(() => { const d = document.createElement('div'); let n = 0; const bad = []; for (const q of DATA.questions) for (const s of ((q.background || {}).code || [])) for (const p of s.parts) { d.innerHTML = codeHtml(p); n++; if (d.textContent !== p.code) bad.push(s.n); } return { n, bad }; });
  ok('highlighting never changes text (' + hlr.n + ' excerpts)', hlr.bad.length === 0, JSON.stringify(hlr.bad));
  const colour = (card, text) => pg.evaluate(([card, text]) => { const s = [...document.querySelectorAll('#' + card + ' .c span')].find(s => s.textContent === text); return s ? getComputedStyle(s).color + (getComputedStyle(s).fontStyle === 'italic' ? ' italic' : '') : null; }, [card, text]);
  const wants = [['snip-2-0', 'FOLDED_MIN_WIDTH', '#c9a7f0', 'constant'], ['snip-2-1', 'buildFoldedNode', '#7fd6a0', 'function'], ['snip-2-1', 'Container', '#e6c98a', 'type'], ['snip-2-1', 'function', '#82b8e8', 'keyword'], ['snip-2-0', '190', '#c9a7f0', 'number'], ['snip-7-0', '// in the app: folded box -> group position', '#6f8578 italic', 'comment'], ['snip-1-0', '"id"', '#9fc6e6', 'JSON key'], ['snip-2-1', '"group"', '#e0b070', 'string']];
  for (const [card, text, hex, what] of wants) { const got = await colour(card, text); const exp = hex.includes('italic') ? rgb(hex.split(' ')[0]) + ' italic' : rgb(hex); ok('colour: ' + what, got === exp, 'got ' + got + ' want ' + exp); }
  const punct = await pg.evaluate(() => { const code = document.querySelector('#snip-5-0'); const w = document.createTreeWalker(code, NodeFilter.SHOW_TEXT); let n; const t = {}; while ((n = w.nextNode())) { if (!n.parentElement.closest('.c')) continue; const p = n.textContent.replace(/[\s\w$"']/g, ''); if (p && !n.parentElement.className.includes('comment')) { const c = getComputedStyle(n.parentElement).color; t[c] = (t[c] || 0) + p.length; } } return t; });
  ok('punctuation is #8a8a8a', Object.keys(punct).length === 1 && Object.keys(punct)[0] === rgb('#8a8a8a'), JSON.stringify(punct));
  const prop = await pg.evaluate(() => { const code = document.querySelector('#snip-2-1'); const s = [...code.querySelectorAll('.c span')].filter(s => s.textContent === 'x' || s.textContent === 'w'); return s.length ? getComputedStyle(s[0]).color : 'plain'; });
  ok('TypeScript properties use the default colour', prop === 'plain', prop);
  ok('default text #d4d4d4 on #0f0f0f', (await css('#snip-6-0 .c', ['color'])).color === rgb('#d4d4d4'));
  // filter + copy
  await pg.click('.filelist button[data-file="server/lib/gallery.ts"]'); ok('filter: one file', await pg.evaluate(() => document.querySelectorAll('.fpanel').length === 1));
  await pg.click('.filelist button[data-file="__sketches__"]'); ok('filter: sketches', await pg.evaluate(() => document.querySelectorAll('.fpanel').length === 1 && document.querySelectorAll('.fpanel.sk').length === 1 && document.querySelectorAll('.fpanel.sk .hint').length === 3));
  await pg.click('.filelist button[data-file="all"]'); ok('filter: all', await pg.evaluate(() => document.querySelectorAll('.fpanel').length === 6));
  await pg.click('.btn-all[data-copyall]'); const clip = await pg.evaluate(() => navigator.clipboard.readText());
  const expect = []; for (const s of src) for (const p of s.parts) expect.push((s.kind === 'sketch' ? '// #' + s.n + ' sketch, not existing code' : '// #' + s.n + ' ' + p.file + (p.lines ? ':' + p.lines : '')) + '\n' + p.code);
  ok('copy all: every part in snippet order with header comments', clip === expect.join('\n\n'), clip.slice(0, 120));
  ok('copy all feedback', (await txt('.btn-all[data-copyall]')) === 'copied');
  const cp = await pg.evaluate(() => { const b = document.querySelector('#snip-5-0 .hint .xcopy'), cs = getComputedStyle(b); return { op: cs.opacity, fs: cs.fontSize, c: cs.color, right: b.getBoundingClientRect().right <= document.querySelector('#snip-5-0 .hint').getBoundingClientRect().right + 1 }; });
  ok('per-part copy sits at the right end of the hint and shows on hover', cp.op === '0' && cp.fs === '11.5px' && cp.c === rgb('#8a8a8a') && cp.right, JSON.stringify(cp));
  await pg.hover('#snip-5-0 .hint'); ok('copy appears on hover', (await css('#snip-5-0 .hint .xcopy', ['opacity'])).opacity === '1'); await pg.mouse.move(0, 0);
  for (const id of ['snip-5-0', 'snip-7-0', 'snip-1-0']) { const [n, pi] = id.replace('snip-', '').split('-').map(Number); await pg.hover('#' + id + ' .hint'); await pg.click('#' + id + ' .xcopy'); const got = await pg.evaluate(() => navigator.clipboard.readText()); const want = src.find(s => s.n === n).parts[pi].code; ok('copy part ' + id + ' = exact code', got === want, got.slice(0, 60)); }
  ok('"copied" shown, then resets (~1.5s)', (await txt('#snip-1-0 .xcopy')) === 'copied');
  await pg.waitForTimeout(1800); ok('copy label resets', (await txt('#snip-1-0 .xcopy')) === 'copy');
  // no file text in the data: a collapsed row opens a message
  const np = await (await b.newContext({ viewport: { width: 1200, height: 900 } })).newPage(); await np.goto('file://' + A[4]); await np.waitForSelector('h1'); await np.keyboard.press('b');
  await np.locator('.fpanel').nth(1).locator('.cr').first().click();
  const msg = await np.evaluate(() => { const m = document.querySelector('.miss'), cs = getComputedStyle(m.querySelector('.tx')); return { text: m.textContent, fs: cs.fontSize, c: cs.color, ff: cs.fontFamily, pl: getComputedStyle(m).paddingLeft, rows: document.querySelectorAll('.cr.on + .ln').length }; });
  ok('no file text: opening a collapsed row shows the message instead of code', msg.text === "Lines 1–23 are not in this example's data. With the file text included, they would appear here." && msg.fs === '13px' && msg.c === rgb('#7a7a7a') && !/mono/i.test(msg.ff) && msg.pl === '60px' && msg.rows === 0, JSON.stringify(msg));
  // keyboard
  ok('footer in background', (await txt('footer .keys')) === 'click a file to filter · Esc back' && (await txt('footer .next')) === '← Question');
  for (const key of ['Escape', 'b', 'Backspace', 'Enter']) {
    await pg.evaluate(() => window.scrollTo(0, 500)); await pg.keyboard.press(key);
    ok('key ' + key + ' returns to question', await pg.evaluate(() => !!document.querySelector('h1') && !document.querySelector('.bg-q')));
    ok('option kept after ' + key, (await pg.evaluate(() => document.querySelector('.opt[aria-checked="true"] .k').textContent)) === '[2]');
    await pg.keyboard.press('b'); ok('opening scrolls to top (' + key + ')', (await pg.evaluate(() => window.scrollY)) === 0);
  }
  await pg.click('footer .next'); ok('← Question returns', await pg.evaluate(() => !document.querySelector('.bg-q')));
  await pg.keyboard.press('w'); await pg.keyboard.type('hello b world'); ok('typed b in the text box is not a shortcut', await pg.evaluate(() => !document.querySelector('.bg-q')));
  await pg.keyboard.press('Escape'); await pg.keyboard.press('b'); await pg.keyboard.press('Escape'); ok('typed text kept after returning', (await pg.inputValue('#own')) === 'hello b world');
  await pg.click('.vswitch button[data-bg="open"]'); ok('clicking the background pill opens', await pg.evaluate(() => !!document.querySelector('.bg-q')));
  await pg.click('.vswitch button[data-bg="close"]'); await pg.click('.vswitch button[data-bg="open"]'); ok('pills switch views', await pg.evaluate(() => !!document.querySelector('.bg-q')));
  await pg.click('.vswitch button[data-bg="close"]');
  ok('opened line in copied answers', (await pg.evaluate(() => buildText())).includes('  opened: background'));
  // question without background
  await pg.keyboard.press('ArrowRight');
  const q2 = await pg.evaluate(() => ({ sw: !!document.querySelector('.vswitch'), hint: document.querySelector('footer .keys').textContent, h1: document.querySelector('h1').textContent }));
  ok('question 2 shows no trace', !q2.sw && !q2.hint.includes('background') && q2.h1.startsWith('The user clicks Done'), JSON.stringify(q2));
  await pg.keyboard.press('b'); ok('B does nothing on question 2', await pg.evaluate(() => !document.querySelector('.bg-q')));
  // phone
  const mp = await (await b.newContext({ viewport: { width: 390, height: 800 } })).newPage();
  await mp.goto('file://' + A[0]); await mp.waitForSelector('h1'); await mp.keyboard.press('b');
  const m = await mp.evaluate(() => { const l = document.querySelector('.filelist'), g = document.querySelector('.groups'); const mn = a => Math.min(...a);
    const fb = [...document.querySelectorAll('.fbody')], hints = [...document.querySelectorAll('.hint .tx, .nt .tx')];
    return { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, listFirst: l.getBoundingClientRect().bottom <= g.getBoundingClientRect().top + 1, lpos: getComputedStyle(l).position,
      scroll: fb.some(p => p.scrollWidth > p.clientWidth), wrap: [...document.querySelectorAll('.ln .c')].every(c => getComputedStyle(c).whiteSpace === 'pre'),
      hintsFit: hints.every(h => h.getBoundingClientRect().width <= h.closest('.fbody').clientWidth + 1),
      tapH: mn([...document.querySelectorAll('.cr, .btn-all')].map(x => x.getBoundingClientRect().height)), rowH: mn([...document.querySelectorAll('.filelist button')].map(x => x.getBoundingClientRect().height)),
      body: getComputedStyle(document.querySelector('.bg-block p:not(.tw-hint)')).fontSize }; });
  ok('phone: no horizontal page scroll', m.sw <= m.cw, JSON.stringify(m));
  ok('phone: file list first, not sticky', m.listFirst && m.lpos === 'static', JSON.stringify(m));
  ok('phone: code scrolls sideways and never wraps; hints and notes wrap inside the panel', m.scroll && m.wrap && m.hintsFit, JSON.stringify(m));
  ok('phone: tap targets >= 44px, body 15-16px', m.tapH >= 44 && m.rowH >= 44 && ['15.5px', '16px', '15px'].includes(m.body), JSON.stringify(m));
  await mp.screenshot({ path: T + '/phone.png' });
  // ---- terms in the question text (8f), on fixtures/terms.json
  const tp = await (await b.newContext({ viewport: { width: 1200, height: 800 } })).newPage(); const terr = []; tp.on('pageerror', x => terr.push(String(x)));
  await tp.goto('file://' + A[5]); await tp.waitForSelector('h1'); await tp.keyboard.press('b'); await tp.waitForSelector('.bg-q');
  const plain = sel => tp.evaluate(s => { const c = document.querySelector(s).cloneNode(true); c.querySelectorAll('.tt').forEach(x => x.remove()); return c.textContent; }, sel);
  const marks = await tp.evaluate(() => [...document.querySelectorAll('.bg-q .mk')].map(m => m.textContent));
  ok('terms are marked in the question: first occurrence only, case-insensitive, a longer overlap wins', JSON.stringify(marks) === JSON.stringify(['folded group', 'dragged too', 'file']), JSON.stringify(marks));
  ok('the question text itself is unchanged', (await plain('.bg-q')) === 'A folded group can be dragged too. What does dragging a folded group change in the file?');
  const hint = await tp.evaluate(() => [...document.querySelectorAll('.tw-hint')].map(h => { const c = h.cloneNode(true); c.querySelectorAll('.tt').forEach(x => x.remove()); const cs = getComputedStyle(h); return { t: c.textContent, fs: cs.fontSize, ff: cs.fontFamily, c: cs.color, n: h.querySelectorAll('.mk').length }; }));
  ok('hint line: "hover or tab to a dotted word · click to pin · esc to close", mono 12px #5e5e5e', hint[0].t === 'hover or tab to a dotted word · click to pin · esc to close' && hint[0].fs === '12px' && /mono/i.test(hint[0].ff) && hint[0].c === rgb('#5e5e5e'), JSON.stringify(hint));
  ok('terms not found (or lost an overlap) go to the "also explained" line, in order', hint[1].t === 'also explained: group · Esc · saved' && hint[1].n === 3 && hint[1].fs === '12px' && hint[1].c === rgb('#5e5e5e'), JSON.stringify(hint[1]));
  const ms = await tp.evaluate(() => { const m = document.querySelector('.bg-q .mk'), cs = getComputedStyle(m), w = m.closest('.tw'), ws = getComputedStyle(w), q = getComputedStyle(document.querySelector('.bg-q')); return { c: cs.color, dl: cs.textDecorationLine, ds: cs.textDecorationStyle, dc: cs.textDecorationColor, off: cs.textUnderlineOffset, cur: cs.cursor, fs: cs.fontSize, qfs: q.fontSize, ff: cs.fontFamily === q.fontFamily, tab: m.getAttribute('tabindex'), role: m.getAttribute('role'), exp: m.getAttribute('aria-expanded'), desc: m.getAttribute('aria-describedby'), tt: !!document.getElementById(m.getAttribute('aria-describedby')), disp: ws.display, pos: ws.position, inside: w.contains(document.getElementById(m.getAttribute('aria-describedby'))), qc: q.color, qlh: q.lineHeight }; });
  ok('marked word: #e0e0e0, dotted #4f6f5a underline 4px offset, help cursor, same font as the question', ms.c === rgb('#e0e0e0') && ms.dl === 'underline' && ms.ds === 'dotted' && ms.dc === rgb('#4f6f5a') && ms.off === '4px' && ms.cur === 'help' && ms.fs === ms.qfs && ms.ff, JSON.stringify(ms));
  ok('marked word: focusable button with aria-expanded and aria-describedby; wrapper inline-block, relative, holds the tooltip', ms.tab === '0' && ms.role === 'button' && ms.exp === 'false' && ms.tt && ms.disp === 'inline-block' && ms.pos === 'relative' && ms.inside, JSON.stringify(ms));
  ok('question text: 19px, #cfcfcf, line height 1.6', ms.qfs === '19px' && ms.qc === rgb('#cfcfcf') && ms.qlh === '30.4px', JSON.stringify(ms));
  ok('a question without terms shows no hint and no fallback line', await (async () => { await tp.keyboard.press('Escape'); await tp.keyboard.press('ArrowRight'); await tp.keyboard.press('b'); await tp.waitForSelector('.bg-q'); const r = await tp.evaluate(() => !document.querySelector('.tw-hint') && !document.querySelector('.tw')); await tp.keyboard.press('Escape'); await tp.keyboard.press('ArrowLeft'); await tp.keyboard.press('b'); await tp.waitForSelector('.bg-q'); return r; })());
  // peek
  const word = '.bg-q > .tw:nth-of-type(1) .mk';
  await tp.hover('.bg-q .mk');
  const pk = await tp.evaluate(() => { const w = document.querySelector('.bg-q .tw'), m = w.querySelector('.mk'), tt = w.querySelector('.tt'), box = tt.querySelector('.tt-box'), mr = w.getBoundingClientRect(), br = box.getBoundingClientRect(), cs = getComputedStyle(box), ts = getComputedStyle(tt), n = getComputedStyle(tt.querySelector('.tt-name')), s = getComputedStyle(tt.querySelector('.tt-s')), e = getComputedStyle(tt.querySelector('.tt-esc'));
    return { open: !tt.hidden, exp: m.getAttribute('aria-expanded'), mc: getComputedStyle(m).color, ud: getComputedStyle(m).textDecorationColor, gap: Math.round(br.top - mr.bottom), left: Math.round(br.left - mr.left), w: Math.round(tt.getBoundingClientRect().width), bg: cs.backgroundColor, bd: cs.borderTopWidth + ' ' + cs.borderTopColor, r: cs.borderRadius, pad: cs.padding, sh: cs.boxShadow, mh: cs.maxHeight, ov: cs.overflowY, z: ts.zIndex, tfs: ts.fontSize, tlh: ts.lineHeight, tws: ts.whiteSpace, tal: ts.textAlign, nfs: n.fontSize, nff: n.fontFamily, nc: n.color, nws: n.whiteSpace, nfl: n.flexShrink, sfs: s.fontSize, slh: s.lineHeight, sc: s.color, esc: e.display, more: !!tt.querySelector('.tt-more'), moreT: tt.querySelector('.tt-more') && tt.querySelector('.tt-more').textContent, defHidden: tt.querySelector('.tt-m').hidden, vis: tt.getBoundingClientRect().right <= innerWidth && tt.getBoundingClientRect().left >= 0, shortT: tt.querySelector('.tt-s').textContent }; });
  ok('hover opens a peek: word turns #fff-less (#e0e0e0 until pinned), underline #7fd6a0', pk.open && pk.exp === 'true' && pk.ud === rgb('#7fd6a0'), JSON.stringify(pk));
  ok('tooltip sits 8px below the word, left-aligned with it, 340px wide', pk.gap === 8 && pk.left === 0 && pk.w === 340, JSON.stringify(pk));
  ok('tooltip look: #141414, 1px #2e2e2e, radius 8, padding 14px 16px, shadow, max height 380 and scrolls, above the page', pk.bg === rgb('#141414') && pk.bd === '1px ' + rgb('#2e2e2e') && pk.r === '8px' && pk.pad === '14px 16px' && pk.sh.includes('0px 12px 32px') && pk.mh === '380px' && pk.ov === 'auto' && Number(pk.z) >= 30, JSON.stringify(pk));
  ok('tooltip text is reset (14px / 1.4, normal wrapping, left aligned); gist 14.5px / 1.55 #c8c8c8', pk.tfs === '14px' && pk.tlh === '19.6px' && pk.tws === 'normal' && pk.tal === 'left' && pk.sfs === '14.5px' && pk.slh === '22.475px' && pk.sc === rgb('#c8c8c8'), JSON.stringify(pk));
  ok('header: term mono 13px #ececec, never wraps or shrinks; no esc control in a peek', /mono/i.test(pk.nff) && pk.nfs === '13px' && pk.nc === rgb('#ececec') && pk.nws === 'nowrap' && pk.nfl === '0' && pk.esc === 'none', JSON.stringify(pk));
  ok('the gist comes from "short"; "+ more" is offered; the definition is hidden', pk.shortT.startsWith('A group collapsed into one small box.') && pk.more && pk.moreT === '+ more' && pk.defHidden, JSON.stringify(pk));
  const tb = await tp.evaluate(() => { const r = document.querySelector('.bg-q .tt-box').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await tp.mouse.move(tb.x, tb.y); ok('moving the pointer from the word into the tooltip keeps it open', await tp.evaluate(() => !document.querySelector('.bg-q .tt').hidden));
  ok('opening a tooltip is recorded in the copied answers', (await tp.evaluate(() => buildText())).includes('  opened: background, term: folded group'), await tp.evaluate(() => buildText()));
  await tp.mouse.move(5, 5); ok('the peek closes when the pointer leaves the word and the tooltip', await tp.evaluate(() => document.querySelector('.bg-q .tt').hidden));
  // pin
  await tp.click('.bg-q .mk');
  const pn = await tp.evaluate(() => { const w = document.querySelector('.bg-q .tw'), m = w.querySelector('.mk'), tt = w.querySelector('.tt'), e = getComputedStyle(tt.querySelector('.tt-esc')); return { open: !tt.hidden, pin: tt.classList.contains('pin'), exp: m.getAttribute('aria-expanded'), c: getComputedStyle(m).color, esc: e.display, efs: e.fontSize, eff: e.fontFamily, ec: e.color }; });
  ok('click pins: word turns #ffffff, an "esc" control appears (mono 11.5px #8a8a8a)', pn.open && pn.pin && pn.exp === 'true' && pn.c === rgb('#ffffff') && pn.esc !== 'none' && pn.efs === '11.5px' && /mono/i.test(pn.eff) && pn.ec === rgb('#8a8a8a'), JSON.stringify(pn));
  await tp.mouse.move(5, 5); ok('a pinned tooltip stays when the pointer leaves', await tp.evaluate(() => !document.querySelector('.bg-q .tt').hidden));
  await tp.keyboard.press('Escape');
  const es = await tp.evaluate(() => ({ closed: document.querySelector('.bg-q .tt').hidden, still: !!document.querySelector('.bg-q'), focus: document.activeElement === document.querySelector('.bg-q .mk') }));
  ok('Esc closes the tooltip only and returns focus to the word', es.closed && es.still && es.focus, JSON.stringify(es));
  await tp.keyboard.press('Escape'); ok('a second Esc leaves Background', await tp.evaluate(() => !document.querySelector('.bg-q')));
  await tp.keyboard.press('b'); await tp.waitForSelector('.bg-q');
  await tp.click('.bg-q .mk'); await tp.click('.bg-q .tt-esc'); ok('the esc control closes a pinned tooltip', await tp.evaluate(() => document.querySelector('.bg-q .tt').hidden));
  await tp.click('.bg-q .mk'); await tp.click('.bg-q .mk'); ok('clicking the word again unpins', await tp.evaluate(() => document.querySelector('.bg-q .tt').hidden));
  await tp.click('.bg-q .mk'); await tp.click('.bg-block h3'); ok('clicking outside closes a pinned tooltip', await tp.evaluate(() => document.querySelector('.bg-q .tt').hidden));
  // more
  await tp.hover('.bg-q .mk'); await tp.click('.bg-q .tt-more');
  await tp.mouse.move(5, 5);
  const mo = await tp.evaluate(() => { const tt = document.querySelector('.bg-q .tt'), m = tt.querySelector('.tt-m'), p = m.querySelector('.tp'), ex = m.querySelector('.tp.ex'), ms = getComputedStyle(m), ps = getComputedStyle(p), es = getComputedStyle(ex), mb = tt.querySelector('.tt-more'), mbs = getComputedStyle(mb); return { pin: tt.classList.contains('pin'), more: tt.classList.contains('more'), w: Math.round(tt.getBoundingClientRect().width), vis: !m.hidden, rule: ms.borderTopWidth + ' ' + ms.borderTopColor, pt: ms.paddingTop, pfs: ps.fontSize, plh: ps.lineHeight, pc: ps.color, ec: es.color, n: m.querySelectorAll('.tp').length, t: mb.textContent, mfs: mbs.fontSize, mc: mbs.color, mff: mbs.fontFamily, last: mb === mb.parentElement.lastElementChild }; });
  ok('"+ more" pins the tooltip and widens it to 480px', mo.pin && mo.more && mo.w === 480, JSON.stringify(mo));
  ok('more: #222 rule with 10px padding, definition 14px / 1.6 #b8b8b8, example #9a9a9a, paragraphs kept', mo.vis && mo.rule === '1px ' + rgb('#222222') && mo.pt === '10px' && mo.pfs === '14px' && mo.plh === '22.4px' && mo.pc === rgb('#b8b8b8') && mo.ec === rgb('#9a9a9a') && mo.n === 3, JSON.stringify(mo));
  ok('toggle reads "− less", mono 12px #7fd6a0, last in the tooltip', mo.t === '− less' && mo.mfs === '12px' && mo.mc === rgb('#7fd6a0') && /mono/i.test(mo.mff) && mo.last, JSON.stringify(mo));
  await tp.click('.bg-q .tt-more'); ok('"− less" folds it back to 340px', await tp.evaluate(() => { const tt = document.querySelector('.bg-q .tt'); return tt.querySelector('.tt-m').hidden && Math.round(tt.getBoundingClientRect().width) === 340 && tt.querySelector('.tt-more').textContent === '+ more'; }));
  await tp.click('.bg-block h3');
  ok('a term whose definition adds nothing beyond its gist has no "+ more"', await tp.evaluate(() => { const w = [...document.querySelectorAll('.bg-q .tw')].find(x => x.querySelector('.mk').textContent === 'file'); return !w.querySelector('.tt-more') && !w.querySelector('.tt-m'); }));
  // one at a time
  await tp.click('.bg-q .tw:nth-of-type(1) .mk'); await tp.click('.bg-q .tw:nth-of-type(2) .mk');
  ok('only one tooltip is open at a time (clicking another word replaces the pinned one)', await tp.evaluate(() => document.querySelectorAll('.tt:not([hidden])').length === 1 && !document.querySelector('.bg-q .tw:nth-of-type(2) .tt').hidden));
  await tp.hover('.bg-q .tw:nth-of-type(3) .mk'); ok('hovering another word does not replace a pinned tooltip', await tp.evaluate(() => document.querySelectorAll('.tt:not([hidden])').length === 1 && !document.querySelector('.bg-q .tw:nth-of-type(2) .tt').hidden));
  await tp.mouse.move(5, 5); await tp.click('.bg-block h3');
  // keyboard
  await tp.focus('.bg-q .mk'); ok('tabbing to a word opens the peek', await tp.evaluate(() => !document.querySelector('.bg-q .tt').hidden && !document.querySelector('.bg-q .tt').classList.contains('pin')));
  await tp.keyboard.press('Enter'); ok('Enter pins (and does not leave Background)', await tp.evaluate(() => document.querySelector('.bg-q .tt').classList.contains('pin') && !!document.querySelector('.bg-q')));
  await tp.keyboard.press('Enter'); ok('Enter again unpins', await tp.evaluate(() => document.querySelector('.bg-q .tt').hidden));
  await tp.keyboard.press('Space'); ok('Space pins', await tp.evaluate(() => document.querySelector('.bg-q .tt').classList.contains('pin')));
  await tp.keyboard.press('Escape'); await tp.evaluate(() => document.activeElement.blur()); await tp.focus('.bg-q .mk'); await tp.keyboard.press('Tab');
  ok('Tab moves from the word into its tooltip without closing it', await tp.evaluate(() => !document.querySelector('.bg-q .tt').hidden && document.activeElement.classList.contains('tt-more')));
  await tp.keyboard.press('Tab'); ok('tabbing out closes the peek', await tp.evaluate(() => document.querySelector('.bg-q .tt').hidden));
  // viewport
  const inView = async page => page.evaluate(() => { const bad = []; document.querySelectorAll('.tw').forEach(w => { const m = w.querySelector('.mk'); m.focus(); m.click(); const r = w.querySelector('.tt-box').getBoundingClientRect(); if (r.left < -0.5 || r.right > innerWidth + 0.5) bad.push(m.textContent + ' ' + Math.round(r.left) + '..' + Math.round(r.right)); document.activeElement.blur(); hideTip(); }); return bad; });
  ok('wide: no tooltip leaves the viewport', (await inView(tp)).length === 0);
  await tp.evaluate(() => { document.body.style.paddingTop = '500px'; });
  await tp.evaluate(() => document.querySelector('.bg-q .mk').click()); const fl = await tp.evaluate(() => { const tt = document.querySelector('.bg-q .tt'), r = tt.querySelector('.tt-box').getBoundingClientRect(), m = document.querySelector('.bg-q .mk').getBoundingClientRect(); return { up: tt.classList.contains('up'), above: r.bottom <= m.top, top: Math.round(r.top) }; });
  ok('with no room below, the tooltip flips above the word and stays on screen', fl.up && fl.above && fl.top >= 0, JSON.stringify(fl));
  await tp.evaluate(() => { hideTip(); document.body.style.paddingTop = ''; });
  const ph = await (await b.newContext({ viewport: { width: 390, height: 800 } })).newPage(); await ph.goto('file://' + A[5]); await ph.waitForSelector('h1'); await ph.keyboard.press('b'); await ph.waitForSelector('.bg-q');
  ok('phone (390px): no tooltip leaves the viewport', (await inView(ph)).length === 0);
  await ph.click('.bg-q .mk'); ok('phone: the tooltip is at most 80vw wide', await ph.evaluate(() => document.querySelector('.bg-q .tt').getBoundingClientRect().width <= innerWidth * 0.8 + 0.5));
  const tc = await (await b.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true })).newPage(); await tc.goto('file://' + A[5]); await tc.waitForSelector('h1'); await tc.keyboard.press('b').catch(() => {}); 
  await tc.evaluate(() => { openBg(); }); await tc.waitForSelector('.bg-q');
  await tc.tap('.bg-q .mk'); ok('touch: the first tap opens the tooltip pinned', await tc.evaluate(() => { const tt = document.querySelector('.bg-q .tt'); return !tt.hidden && tt.classList.contains('pin'); }));
  const hit = await tc.evaluate(() => ({ coarse: matchMedia('(pointer: coarse)').matches, before: getComputedStyle(document.querySelector('.bg-q .mk'), '::before').height, more: document.querySelector('.bg-q .tt-more').getBoundingClientRect().height }));
  ok('touch: hit areas of at least 44px (word and "+ more")', !hit.coarse || (parseFloat(hit.before) >= 44 && hit.more >= 44), JSON.stringify(hit));
  await tc.tap('.bg-block h3'); ok('touch: tapping outside closes it', await tc.evaluate(() => document.querySelector('.bg-q .tt').hidden));
  ok('terms tests: no page errors', terr.length === 0, terr.join(' | '));
  // parity with the old template on a question that has no background
  const grab = async f => { const p = await (await b.newContext({ viewport: { width: 1200, height: 900 } })).newPage(); await p.goto('file://' + f); await p.waitForSelector('h1'); const r = await p.evaluate(() => ({ main: document.getElementById('main').innerHTML, footer: document.getElementById('footer').innerHTML, progress: document.getElementById('progress').innerHTML })); await p.close(); return r; };
  const a = await grab(A[2]), n = await grab(A[3]);
  ok('no-background question is byte-identical to the old page (main, footer, progress)', a.main === n.main && a.footer === n.footer && a.progress === n.progress);
  // the 21-question GH13 page
  const gp = await (await b.newContext({ viewport: { width: 1200, height: 900 } })).newPage(); const gerr = []; gp.on('pageerror', e => gerr.push(String(e)));
  await gp.goto('file://' + A[1]); await gp.waitForSelector('h1');
  const g = await gp.evaluate(() => { const d = document.createElement('div'); let n = 0, lib = 0; const bad = []; for (const q of DATA.questions) for (const s of ((q.background || {}).code || [])) for (const p of s.parts) { d.innerHTML = codeHtml(p); n++; if (/hljs-/.test(d.innerHTML)) lib++; if (d.textContent !== p.code) bad.push(q.id + '#' + s.n); } return { n, lib, bad, nq: DATA.questions.length }; });
  ok('GH13 page: ' + g.nq + ' questions, text unchanged for ' + g.n + ' excerpts', g.nq === 21 && g.bad.length === 0, JSON.stringify(g.bad));
  ok('GH13 page: highlight.js styled the excerpts (' + g.lib + ' of ' + g.n + ')', g.lib >= g.n - 4 && (await gp.evaluate(() => typeof hljs)) === 'object', g.lib + '/' + g.n);
  await gp.keyboard.press('2'); await gp.keyboard.press('ArrowRight'); await gp.keyboard.press('b');
  ok('GH13 page: background opens on Q2 with a Question heading first', (await gp.evaluate(() => document.querySelector('.bg-block h3').textContent)) === 'Question');
  ok('GH13 page: a term without "short" shows the first sentence of its definition in its tooltip', await gp.evaluate(() => { const t = byId.Q2.bg.terms[0]; return !t.short && document.querySelector('#tt-0 .tt-s').textContent === t.definition.match(/^[\s\S]*?[.!?](?=\s|$)/)[0]; }));
  await gp.evaluate(() => { go('Q3'); }); await gp.keyboard.press('b'); await gp.waitForSelector('.bg-q');
  await gp.evaluate(() => { document.querySelectorAll('.mk').forEach(m => m.click()); hideTip(); });
  const oa = await gp.evaluate(() => buildText());
  ok('every opened term is recorded in the copied answers', oa.includes('  opened: background, term: lenient format, term: auto layout'), oa.slice(-300));
  await gp.evaluate(() => { go('Q2'); }); await gp.keyboard.press('b');
  ok('no console errors', errs.length === 0 && gerr.length === 0, errs.concat(gerr).join(' | '));
  await pg.screenshot({ path: T + '/desktop.png', fullPage: false });
  console.log(res.join('\n')); await b.close();
})();
