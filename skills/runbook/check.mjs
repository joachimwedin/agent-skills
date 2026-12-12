// Browser check of a built runbook page: the spec's end-to-end acceptance check.
// Usage: PLAYWRIGHT=<path to playwright-core> node check.mjs <page.html> <runbook.json>
// Prints PASS or FAIL per check; exits 1 on any FAIL, 2 when the browser can't start.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const [page, json] = process.argv.slice(2);
if (!page || !json) { console.error('usage: node check.mjs <page.html> <runbook.json>'); process.exit(2); }
const data = JSON.parse(readFileSync(json, 'utf8'));
let chromium;
try { ({ chromium } = require(process.env.PLAYWRIGHT || 'playwright-core')); }
catch { console.error('playwright-core not found: set PLAYWRIGHT to its folder'); process.exit(2); }

const results = [];
const ok = (name, pass, detail) => results.push(pass ? `PASS ${name}` : `FAIL ${name}  -> ${detail}`);
const url = 'file://' + resolve(page);
const total = data.PLAN.reduce((n, s) => n + s.steps.length, 0);

const browser = await chromium.launch().catch(e => { console.error(String(e)); process.exit(2); });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const pg = await ctx.newPage();
const errors = [];
pg.on('pageerror', e => errors.push(String(e)));
pg.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await pg.goto(url);
await pg.waitForSelector('#ix .xr');

const rows = await pg.$$eval('#ix .xr', rs => rs.map(r => ({
  name: r.querySelector('.xt').textContent,
  agent: +r.querySelector('.xc .a').textContent,
  human: +r.querySelector('.xc .h').textContent,
})));
ok('index lists every section', rows.length === data.PLAN.length && rows.every((r, i) => r.name === data.PLAN[i].n),
  JSON.stringify(rows.map(r => r.name)));
const countsRight = data.PLAN.every((s, i) => rows[i]
  && rows[i].agent === s.steps.filter(x => x.w === 'agent').length
  && rows[i].human === s.steps.filter(x => x.w === 'human').length);
ok('index Agent/Human counts', countsRight, JSON.stringify(rows));
ok('steps start closed', await pg.$$eval('.cd .bd', bs => bs.every(b => b.offsetHeight === 0)), 'an open step on load');
const sums = await pg.$$eval('#ix .xr .xs', xs => xs.map(x => x.textContent));
ok('index shows every summary', sums.length === data.PLAN.length && sums.every((s, i) => s === data.PLAN[i].s), JSON.stringify(sums));
ok('header starts at 0', (await pg.textContent('#cnt')) === `0 of ${total} steps`, await pg.textContent('#cnt'));

const n = data.PLAN[0].steps.length;
for (let j = 1; j <= n; j++) await pg.click(`#k1\\.${j}`);
await pg.waitForTimeout(600);
ok('finished section stays in place', await pg.$$eval('#g0 .cd', cs => cs.every(c => c.offsetHeight > 0)), 'a card of section 1 is hidden');
ok('heading says Complete', (await pg.textContent('#h0 .gst')) === 'Complete', await pg.textContent('#h0 .gst'));
ok('index shows ✓', (await pg.textContent('#ix .xr .xf')) === '✓', await pg.textContent('#ix .xr .xf'));
ok('header count rises', (await pg.textContent('#cnt')) === `${n} of ${total} steps`, await pg.textContent('#cnt'));

await pg.reload();
await pg.waitForSelector('#ix .xr');
ok('ticks survive a reload', (await pg.textContent('#cnt')) === `${n} of ${total} steps`, await pg.textContent('#cnt'));

await pg.setViewportSize({ width: 390, height: 844 });
await pg.waitForTimeout(200);
const overflow = await pg.evaluate(() => {
  const wide = document.documentElement.scrollWidth > document.documentElement.clientWidth;
  const culprits = [...document.querySelectorAll('body *')]
    .filter(e => !e.closest('pre') && e.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
    .slice(0, 3).map(e => e.className || e.tagName);
  return { wide, culprits };
});
ok('nothing scrolls sideways at 390px', !overflow.wide && overflow.culprits.length === 0, JSON.stringify(overflow));
ok('no console errors', errors.length === 0, errors.join(' | '));

await browser.close();
console.log(results.join('\n'));
process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0);
