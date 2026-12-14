// 상세 패널용 신호 카드(작은 카드). 신호 id만 주면 원문을 불러와 카드로 그린다.
import { api } from './api.js';
import { h } from './util.js';
import { themeQ } from './theme.js';
import { sourceList, srcItem } from './views/packet.js';

const KIND = { '이머징 이슈': { icon: '◆', cls: 'k-em' }, '약신호': { icon: '◇', cls: 'k-ws' } };
export const kindOf = (t) => KIND[t] || { icon: '●', cls: 'k-etc' };
export const fmtD = (d) => { const k = String(d || '').replace(/\D/g, ''); return k.length === 8 ? `${k.slice(0, 4)}.${k.slice(4, 6)}.${k.slice(6)}` : (d || '날짜 미상'); };
export const domainOf = (raw) => { const m = String(raw || '').match(/https?:\/\/(?:www\.)?([^/\s\]]+)/); return m ? m[1] : ''; };

let seq = 0;
export function signalCard(sid, { open = false, counter = false } = {}) {
  const key = `sc${++seq}`;
  const card = h('article', { class: 'sc' + (counter ? ' counter' : ''), 'data-sid': sid }, h('div', { class: 'sc-load muted small' }, `${sid} 불러오는 중…`));
  api.signal(sid).then((s) => {
    const k = kindOf(s.type), src = sourceList(s.source), dom = domainOf(s.source), pid = `${key}-b`;
    const body = h('div', { class: 'sc-body', id: pid, hidden: !open },
      h('p', { class: 'sc-full' }, s.content || '설명이 없습니다.'),
      s.detail ? h('p', { class: 'small muted' }, s.detail) : null,
      h('div', { class: 'src-h' }, `출처 ${src.length}건`), h('ul', { class: 'src-list' }, src.map(srcItem)),
      h('a', { class: 'small', href: `#/signals/${encodeURIComponent(sid)}${themeQ()}` }, '신호 카드 탭에서 보기 →'));
    const btn = h('button', { type: 'button', class: 'sc-open', 'aria-expanded': String(open), 'aria-controls': pid,
      onclick() { const o = btn.getAttribute('aria-expanded') === 'true'; btn.setAttribute('aria-expanded', String(!o)); body.hidden = o; } },
      h('span', { class: 'sc-top' }, h('span', { class: `chip sg-kind ${k.cls}` }, h('span', { 'aria-hidden': 'true' }, k.icon), s.type || '유형 미상'),
        counter ? h('span', { class: 'chip danger' }, '⚠ 반증') : null, h('time', null, fmtD(s.date))),
      h('span', { class: 'sc-title' }, s.name),
      h('span', { class: 'sc-meta' }, h('span', { class: 'sg-dom' }, dom ? `↗ ${dom}` : '출처 주소 없음'), h('span', { class: 'sg-more' }, '펼치기·접기')));
    card.replaceChildren(btn, body);
  }).catch((err) => card.replaceChildren(h('div', { class: 'small', style: 'color:var(--danger)' }, `${sid}: 신호 원문을 불러오지 못했습니다. ${err.message || ''}`)));
  return card;
}
// 카드 여러 장(5장 넘으면 '더 보기')
export function signalCards(ids, opts = {}) {
  const wrap = h('div', { class: 'sc-list' }), LIM = 5;
  const all = ids.map((id) => signalCard(id, opts));
  wrap.append(...all.slice(0, LIM));
  if (all.length > LIM) {
    const more = h('button', { type: 'button', class: 'btn small', onclick: () => { more.remove(); wrap.append(...all.slice(LIM)); } }, `나머지 ${all.length - LIM}건 더 보기`);
    wrap.append(more);
  }
  return wrap;
}
