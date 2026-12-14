// 한/영 전환: 화면 문구만 번역한다(데이터 본문은 한국어 그대로).
// 방식: 한국어 문구 사전(i18n_en.js)으로 DOM의 글자와 접근성 속성을 영어로 바꾸고, 원문을 보관해 한국어로 되돌린다.
import { PAIRS } from './i18n_en.js';

const HAN = /[\u3131-\u318E\uAC00-\uD7A3]/;
const KEY = 'kg-lang';
const ATTRS = ['aria-label', 'title', 'placeholder', 'alt', 'content', 'data-tip'];
const EX = new Map();
const PATS = [];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
for (const [ko, en] of PAIRS) {
  if (!ko.includes('{}')) { EX.set(ko, en); continue; }
  const parts = ko.split('{}');
  const lit = parts.join('').replace(/\s/g, '').length;
  const g = lit <= 1 && ko.startsWith('{}') ? '([\\d,.\\-–/]*)' : '([\\s\\S]*?)'; // 짧은 꼬리표(건·개 등)는 숫자에만 적용해 데이터 글자를 건드리지 않는다
  PATS.push({ re: new RegExp('^' + parts.map(esc).join(g) + '$'), en, lit });
}
PATS.sort((a, b) => b.lit - a.lit);

function tr(s, depth = 0) {
  if (!s || !HAN.test(s) || depth > 6) return s;
  if (EX.has(s)) return EX.get(s);
  const m0 = s.match(/^(\s*)([\s\S]*?)(\s*)$/);
  if (m0[1] || m0[3]) { const c = m0[2]; if (c && c !== s) { const t = tr(c, depth + 1); if (t !== c) return m0[1] + t + m0[3]; } }
  for (const p of PATS) {
    const m = s.match(p.re);
    if (m) return p.en.replace(/\{(\d+)\}/g, (_, i) => tr(m[+i] ?? '', depth + 1));
  }
  for (const sep of [' · ', ', ', ' / ', '\n']) {
    if (!s.includes(sep)) continue;
    const segs = s.split(sep), out = segs.map((x) => tr(x, depth + 1));
    if (out.some((x, i) => x !== segs[i])) return out.join(sep);
  }
  return s;
}

let lang = 'ko';
const tOrig = new WeakMap(); // text node -> {ko, en}
const aOrig = new WeakMap(); // element -> Map(attr -> {ko, en})
let titleKo = null;

function xText(n) {
  const v = n.data, r = tOrig.get(n);
  if (r && v === r.en) return;
  if (!HAN.test(v)) { if (r) tOrig.delete(n); return; }
  const en = tr(v);
  if (en !== v) { tOrig.set(n, { ko: v, en }); n.data = en; } else if (r) tOrig.delete(n);
}
function xAttr(el, a) {
  if (a === 'content' && el.tagName !== 'META') return;
  const v = el.getAttribute(a); if (v == null) return;
  let m = aOrig.get(el), r = m && m.get(a);
  if (r && v === r.en) return;
  if (!HAN.test(v)) { if (r) m.delete(a); return; }
  const en = tr(v);
  if (en !== v) { if (!m) aOrig.set(el, (m = new Map())); m.set(a, { ko: v, en }); el.setAttribute(a, en); } else if (r) m.delete(a);
}
function walk(root) {
  if (root.nodeType === 3) { if (root.parentNode && !/^(SCRIPT|STYLE)$/.test(root.parentNode.nodeName)) xText(root); return; }
  if (root.nodeType !== 1) return;
  if (/^(SCRIPT|STYLE)$/.test(root.nodeName)) return;
  const els = [root, ...root.querySelectorAll('*')];
  for (const el of els) for (const a of ATTRS) if (el.hasAttribute(a)) xAttr(el, a);
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (/^(SCRIPT|STYLE)$/.test(n.parentNode.nodeName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  for (let n = tw.nextNode(); n; n = tw.nextNode()) xText(n);
}
function restore(root) {
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) { const r = tOrig.get(n); if (r && n.data === r.en) n.data = r.ko; tOrig.delete(n); }
  for (const el of root.querySelectorAll('*')) { const m = aOrig.get(el); if (!m) continue; for (const [a, r] of m) if (el.getAttribute(a) === r.en) el.setAttribute(a, r.ko); aOrig.delete(el); }
}

const mo = new MutationObserver((recs) => {
  if (lang !== 'en') return;
  for (const r of recs) {
    if (r.type === 'characterData') xText(r.target);
    else if (r.type === 'attributes') xAttr(r.target, r.attributeName);
    else r.addedNodes.forEach(walk);
  }
});

function note(on) {
  let el = document.getElementById('lang-note');
  if (!el) {
    const nb = document.querySelector('.notice'); if (!nb) return;
    el = document.createElement('span'); el.id = 'lang-note'; el.className = 'lang-note';
    el.textContent = 'Data content is shown in Korean for now'; nb.appendChild(el);
  }
  el.hidden = !on;
}
function button() {
  const b = document.getElementById('lang'); if (!b) return;
  b.textContent = lang === 'en' ? 'KO' : 'EN';
  b.setAttribute('aria-label', lang === 'en' ? 'Switch to Korean' : 'Switch to English');
  b.setAttribute('title', lang === 'en' ? '한국어로 보기' : 'View in English');
}

// SVG처럼 글자를 JS에서 줄바꿈하는 곳에서 쓴다: 영어 모드면 번역한 문구를 돌려준다.
export function tx(s) { return lang === 'en' ? tr(s) : s; }
export function getLang() { return lang; }
export function setLang(next, persist = true) {
  lang = next === 'en' ? 'en' : 'ko';
  if (persist) { try { localStorage.setItem(KEY, lang); } catch (e) { /* 저장 불가 */ } }
  document.documentElement.lang = lang;
  if (titleKo === null) titleKo = document.title;
  if (lang === 'en') { walk(document.documentElement); document.title = tr(document.title); }
  else { restore(document.documentElement); if (titleKo) document.title = titleKo; }
  note(lang === 'en'); button();
  document.dispatchEvent(new CustomEvent('langchange', { detail: lang }));
}
export function initI18n() {
  let q = null, saved = null;
  try { q = new URLSearchParams(location.search).get('lang'); saved = localStorage.getItem(KEY); } catch (e) { /* 무시 */ }
  const start = (q === 'en' || q === 'ko') ? q : (saved === 'en' ? 'en' : 'ko');
  mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  const b = document.getElementById('lang');
  if (b) b.addEventListener('click', () => setLang(lang === 'en' ? 'ko' : 'en'));
  setLang(start, q == null);
}
