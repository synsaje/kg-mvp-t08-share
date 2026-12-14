import { api } from '../api.js';
import { h, term, pageHead, stateView } from '../util.js';

const FLAGS = ['근거 신호 부족', '반증 미수집', '출처 단일', '검증 이견', '고립 변수'];
const FLAG_TIP = {
  '근거 신호 부족': '이 변수를 뒷받침하는 관측이 거의 없습니다.',
  '반증 미수집': '이 변수와 이어진 연결에 대해 어긋나는 관측을 아직 모으지 못했습니다.',
  '출처 단일': '근거가 한두 곳의 출처에만 기대고 있습니다.',
  '검증 이견': '이어진 연결 중 에이전트 검증이 의견을 달리한 것이 있습니다.',
  '고립 변수': '연결이 하나 이하라 지도 안에서 사실상 따로 놀고 있습니다.',
};
const PRI = { 1: '1순위', 2: '2순위', 3: '3순위' };

export async function render() {
  const g = await api.gaps();
  const root = h('div');
  const rows = g.rows || [];
  root.append(pageHead('5 · 확인 공백 지도', '어디가 얇은가 — 더 확인해야 할 곳',
    '근거가 부족하거나 한쪽으로 치우친 변수를 위쪽에 올렸습니다. 표시가 많다고 틀렸다는 뜻은 아니며, 먼저 보강할 곳이라는 뜻입니다. 변수 이름을 누르면 지도로 이동합니다.'));
  if (!rows.length) { root.append(stateView('empty', '표시할 확인 공백이 없습니다', '이 주제는 아직 준비 중(변수 초안 없음)이거나, 모든 변수가 점검 기준을 통과했습니다. 준비 중인 주제는 주제 선택기에 “준비 중”으로 표시됩니다.')); return root; }

  let sortKey = 'priority';
  const body = h('tbody'), table = h('table', { class: 'gaps' });
  const mx = Math.max(...rows.map((r) => r.n_evidence), 1);
  const sorters = {
    priority: (a, b) => a.priority - b.priority || b.gap_flags.length - a.gap_flags.length || a.n_evidence - b.n_evidence,
    evidence: (a, b) => a.n_evidence - b.n_evidence,
    name: (a, b) => a.name.localeCompare(b.name, 'ko'),
    flags: (a, b) => b.gap_flags.length - a.gap_flags.length,
  };
  const fillBody = () => {
    body.replaceChildren(...rows.slice().sort(sorters[sortKey]).map((r) => h('tr', null,
      h('td', null, h('span', { class: `pri p${r.priority}` }, h('span', { class: 'bars', 'aria-hidden': 'true' }, [1, 2, 3].map((i) => h('i', { class: i >= r.priority ? 'on' : null, style: `height:${6 + i * 3}px` }))), PRI[r.priority] || `${r.priority}순위`)),
      h('td', null, h('a', { class: 'vlink', href: `#/cld/node/${r.variable_id}` }, r.name)),
      h('td', null, h('div', { class: 'barcell' }, h('span', { class: 'bar', style: `width:${Math.round((r.n_evidence / mx) * 70)}px` }), r.n_evidence)),
      h('td', { class: 'c' }, r.n_sources),
      h('td', { class: 'c' }, `${r.n_edges_in} / ${r.n_edges_out}`),
      h('td', { class: 'c' }, r.n_unverified_edges ? `◌ ${r.n_unverified_edges}` : '–'),
      ...FLAGS.map((f) => { const on = r.gap_flags.includes(f); return h('td', { class: 'c' }, h('span', { class: `cell ${on ? 'on' : 'off'}${f === '검증 이견' ? ' f-dissent' : ''}`, role: 'img', 'aria-label': `${f}: ${on ? '해당' : '해당 없음'}` }, on ? '●' : '·')); }),
      h('td', null, h('div', { class: 'rowact' }, h('a', { class: 'btn small', href: `#/cld/node/${r.variable_id}` }, '근거·연결'))))));
  };
  const th = (label, key) => h('th', { 'aria-sort': 'none' }, key ? h('button', { class: 'vlink', type: 'button', style: 'font-size:inherit;color:inherit;text-decoration:none', onclick: () => { sortKey = key; fillBody(); } }, label + ' ↕') : label);
  table.append(h('thead', null, h('tr', null, th('우선순위', 'priority'), th('변수', 'name'), th('근거 신호', 'evidence'), h('th', { class: 'c' }, '출처 수'), h('th', { class: 'c' }, '들어오는 / 나가는 연결'), h('th', { class: 'c' }, '미검증 연결'),
    ...FLAGS.map((f) => h('th', { class: 'c', 'data-tip': FLAG_TIP[f], tabindex: '0' }, f)), h('th', null, '이동'))), body);
  fillBody();

  const n1 = rows.filter((r) => r.priority === 1).length;
  root.append(
    h('div', { class: 'gap-controls' },
      h('div', { class: 'stat' }, h('b', null, n1), h('span', null, '먼저 볼 변수(1순위)')),
      h('div', { class: 'stat' }, h('b', null, rows.length), h('span', null, '전체 변수')),
      h('p', { class: 'small muted', style: 'margin:0;max-width:520px' }, '● 는 해당 공백 표시, · 는 해당 없음입니다. 열 제목에 올리면 ', term('공백 플래그', '공백 플래그'), ' 뜻이 나옵니다. 열 제목 ‘우선순위·변수·근거 신호’를 눌러 정렬할 수 있습니다.')),
    h('div', { class: 'card table-card' }, table));
  return root;
}
