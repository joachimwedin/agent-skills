const escCode = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const span = (cls, text) => '<span class="t-' + cls + '">' + escCode(text) + '</span>';
// Fallback highlighter: one regular expression, first alternative wins. Used when an excerpt carries no markup from the build step.
const SPEC_RE = /(\/\/[^\n]*)|("(?:[^"\\\n]|\\.)*"|'[^'\n]*'|`[^`]*`)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_$][\w$]*)|(\s+)|([^\sA-Za-z_$\d"'`]+)/g;
const SPEC_KW = new Set('function const let var return for of in if else continue break throw new export import from type interface true false null undefined void async await each'.split(' '));
function hlSpec(code) {
  let out = '', last = 0, m;
  SPEC_RE.lastIndex = 0;
  while ((m = SPEC_RE.exec(code))) {
    out += escCode(code.slice(last, m.index));   // characters no alternative matched stay as plain text
    last = SPEC_RE.lastIndex;
    const t = m[0];
    if (m[1]) out += span('c', t);
    else if (m[2]) out += span(t[0] === '"' && /^\s*:/.test(code.slice(last)) ? 'k' : 's', t);
    else if (m[3]) out += span('n', t);
    else if (m[4]) {
      if (SPEC_KW.has(t)) out += span('kw', t);
      else if (/^\s*\(/.test(code.slice(last))) out += span('f', t);
      else if (/^[A-Z][a-z]/.test(t)) out += span('ty', t);
      else if (t.length > 1 && /^[A-Z_]+$/.test(t)) out += span('co', t);
      else out += escCode(t);
    } else if (m[5]) out += escCode(t);
    else out += span('p', t);
  }
  return out + escCode(code.slice(last));
}
// Highlighting: highlight.js (vendor/highlight.min.js) for TypeScript, JavaScript, JSON and CSS; the scanner above for everything else
// and whenever highlight.js is missing or would change the text.
const HL_LANG = f => !f ? 'typescript' : /\.json$/i.test(f) ? 'json' : /\.css$/i.test(f) ? 'css' : /\.([cm]?[jt]sx?)$/i.test(f) ? 'typescript' : null;
const HL_SKIP = /hljs-(comment|quote|string|regexp|number|attr|property|key|template-variable|punctuation|operator)\b/;
const HL_PUNCT = /(?:&(?:lt|gt|amp|quot|#x27);|[^\sA-Za-z_$\d&])+/g;
// highlight.js does not tag punctuation in TypeScript: wrap runs of punctuation and operators, except inside comments, strings, numbers and keys.
function hlPunctuation(html) {
  const stack = []; let out = '';
  for (const m of html.matchAll(/(<span[^>]*>)|(<\/span>)|([^<]+)/g)) {
    if (m[1]) { stack.push(m[1]); out += m[1]; }
    else if (m[2]) { stack.pop(); out += m[2]; }
    else out += stack.some(s => HL_SKIP.test(s)) ? m[3] : m[3].replace(HL_PUNCT, x => '<span class="hljs-punctuation">' + x + '</span>');
  }
  return out;
}
function hlLib(code, file) {
  const lang = HL_LANG(file);
  if (!lang || typeof hljs === 'undefined') return null;
  try {
    let html = hljs.highlight(code, { language: lang, ignoreIllegals: true }).value;
    // only JSON keys use the key colour; in TypeScript, properties stay the default colour
    html = lang === 'json' ? html.replace(/hljs-attr/g, 'hljs-key') : html.replace(/<span class="hljs-(attr|property)">([^<]*)<\/span>/g, '$2');
    html = hlPunctuation(html);
    const probe = document.createElement('div'); probe.innerHTML = html;
    return probe.textContent === code ? html : null;
  } catch (e) { return null; }
}
const codeHtml = p => p.hl != null ? p.hl : (p.hl = hlLib(p.code, p.file) || hlSpec(p.code));
function normBg(b) {
  if (!b || typeof b !== 'object') return null;
  const terms = Array.isArray(b.terms) ? b.terms.filter(t => t && t.term && t.definition) : [];
  const why = typeof b.why === 'string' && b.why.trim() ? b.why : '';
  const code = Array.isArray(b.code) ? b.code : [];
  if (!terms.length && !why && !code.length) return null;
  return { terms, why, code };
}

// split highlighted markup into lines, closing and reopening spans that run across a line break
function splitLines(html) {
  const out = []; let cur = ''; const stack = [];
  for (const m of html.matchAll(/(<span[^>]*>)|(<\/span>)|([^<]+)/g)) {
    if (m[1]) { stack.push(m[1]); cur += m[1]; }
    else if (m[2]) { stack.pop(); cur += m[2]; }
    else m[3].split('\n').forEach((t, i) => { if (i > 0) { cur += '</span>'.repeat(stack.length); out.push(cur); cur = stack.join(''); } cur += t; });
  }
  out.push(cur + '</span>'.repeat(stack.length));
  return out;
}
