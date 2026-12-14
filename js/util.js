// 작은 DOM 도우미와 공용 표시 요소 (innerHTML을 쓰지 않아 데이터가 코드로 해석되지 않는다)
const SVGNS = 'http://www.w3.org/2000/svg';

export function h(tag, attrs, ...kids) {
  const el = tag.startsWith('svg:') ? document.createElementNS(SVGNS, tag.slice(4)) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids);
  return el;
}
function add(el, kids) {
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}
export const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };

/* 전문용어 한 줄 풀이 (툴팁은 main.js 가 한 곳에서 처리) */
export const TERMS = {
  '극성': '원인이 늘 때 결과도 같이 늘면 +(같은 방향), 반대로 줄면 −(반대 방향)입니다.',
  '시차': '원인이 바뀐 뒤 결과에 나타나기까지 걸리는 시간입니다.',
  '구조 신뢰도': '이 인과 연결이 구조적으로 얼마나 탄탄한지 에이전트가 매긴 등급입니다. 맞는지 보증하는 값은 아닙니다.',
  '기전': '원인이 어떤 경로로 결과를 만드는지에 대한 설명입니다.',
  '강화 순환(R)': '변화가 돌고 돌며 스스로 커지는 고리입니다. 눈덩이 효과에 가깝습니다.',
  '균형 순환(B)': '변화가 돌고 돌며 원래 자리로 되돌려지는 고리입니다. 제동 장치에 가깝습니다.',
  '검증 상태': '에이전트가 출처와 대조해 연결을 확인했는지를 뜻합니다. 사람의 검증이 아닙니다.',
  '반증': '가설이나 연결과 어긋나는 관측입니다. 가설을 의심할 근거가 됩니다.',
  '근거 신호': '변수나 연결을 뒷받침하는 개별 관측(기사·공시·보고서 등)입니다.',
  '공백 플래그': '근거가 얇거나 한쪽으로 치우친 곳에 붙이는 점검 표시입니다. 틀렸다는 뜻이 아니라 더 확인이 필요하다는 뜻입니다.',
  '성숙도': '가설이 얼마나 다듬어졌는지에 대한 표시입니다.',
  '출처 단일': '근거가 한 곳의 출처에만 기대고 있는 상태입니다.',
  '주장 일치': '인용한 출처 내용이 연결의 주장과 맞는 정도입니다.',
  '1차 파급': '중심 변수가 바뀔 때 바로 이어서 바뀌는 변수입니다.',
  '2차 파급': '1차 파급이 다시 불러오는 변화입니다.',
  '3차 파급': '2차 파급이 다시 불러오는 변화입니다.',
};
export function term(label, key) {
  const t = TERMS[key || label] || '';
  return h('span', { class: 'term', tabindex: '0', 'data-tip': t }, label);
}

export const STATUS = {
  '에이전트 검증 통과': { key: 'ok', icon: '✓', dash: '' },
  '에이전트 초안, 미검증': { key: 'draft', icon: '◌', dash: '5 6' },
  '에이전트 검증 이견': { key: 'dissent', icon: '!', dash: '10 4 2 4' },
};
export const statusInfo = (s) => STATUS[s] || { key: 'draft', icon: '◌', dash: '5 6' };

export function lineSample(dash, color = 'currentColor', w = 34) {
  return h('svg:svg', { width: w, height: 10, viewBox: `0 0 ${w} 10`, 'aria-hidden': 'true' },
    h('svg:line', { x1: 1, y1: 5, x2: w - 1, y2: 5, stroke: color, 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-dasharray': dash || null }));
}
export function statusChip(status) {
  const s = statusInfo(status);
  return h('span', { class: `chip ${s.key}` }, h('span', { 'aria-hidden': 'true' }, s.icon), status);
}
export const polGlyph = (p) => (p === '+' ? '+' : '−');
export function polBadge(p) {
  const pos = p === '+';
  return h('span', { class: `pol ${pos ? 'pos' : 'neg'}`, title: pos ? '극성 +: 같은 방향' : '극성 −: 반대 방향' }, polGlyph(p));
}
export const loopLabel = (l) => `${l.type === 'R' ? '↻' : '⇄'} ${l.name || l.id}`;

export function stateView(kind, title, text, action) {
  const glyph = { loading: '…', empty: '○', error: '⚠' }[kind];
  return h('div', { class: `state ${kind}`, role: kind === 'error' ? 'alert' : null },
    h('div', null, h('div', { class: 'glyph', 'aria-hidden': 'true' }, glyph), h('h2', null, title), text ? h('p', null, text) : null, action || null));
}
export function loadingView(rows = 6) {
  return h('div', { class: 'view-in', 'aria-busy': 'true' },
    h('span', { class: 'sr-only' }, '불러오는 중'),
    h('div', { class: 'skeleton', style: 'height:44px;width:42%;margin-bottom:24px' }),
    ...Array.from({ length: rows }, (_, i) => h('div', { class: 'skeleton sk-row', style: `width:${92 - i * 9}%` })),
    h('div', { class: 'skeleton', style: 'height:260px;margin-top:20px' }));
}
export function pageHead(eyebrow, title, lead, extra, tight) {
  return h('header', { class: 'page-head' + (tight ? ' tight' : '') }, h('div', { class: 'eyebrow' }, eyebrow), h('h1', null, title), lead ? h('p', null, lead) : null, extra || null);
}
export const fmtDate = (d) => (d || '').replace(/-/g, '.');
export const byId = (arr) => Object.fromEntries(arr.map((x) => [x.id, x]));
