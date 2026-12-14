import { api } from '../api.js';
import { trData } from '../i18n_data.js';
import { h, term, pageHead, statusChip, polBadge, stateView, fmtDate, byId, loopLabel } from '../util.js';

export async function render(params) {
  const [ov, cld] = await Promise.all([api.overview(), api.cld()]);
  const root = h('div');
  const c = ov.counts || {};
  root.append(pageHead('2 · 이슈 패킷', '가설 하나를 근거 신호로 풀어 읽기',
    '가설을 고르면 그 가설을 떠받치는 관측(근거 신호)과, 이어진 변수·순환, 그리고 가설과 어긋나는 관측(반증)을 한곳에서 볼 수 있습니다.',
    h('div', { class: 'statline' }, ...[['가설', c.hypotheses], ['근거 신호', c.signals], ['변수', c.variables], ['연결(간선)', c.edges], ['순환', c.loops]]
      .map(([k, v]) => h('div', { class: 'stat' }, h('b', null, v ?? '–'), h('span', null, k))))));

  if (!c.variables) root.append(h('p', { class: 'assume' }, h('b', null, '준비 중: '), '이 주제는 변수·연결·순환 초안이 아직 없습니다. 가설과 근거 신호만 볼 수 있고, 지도 연결은 비어 있습니다.'));
  if (!ov.hypotheses?.length) { root.append(stateView('empty', '아직 가설이 없습니다', '데이터를 불러오면 가설 목록이 여기에 나타납니다.')); return root; }
  const hid = params[0] && ov.hypotheses.some((x) => x.id === params[0]) ? params[0] : ov.hypotheses[0].id;

  const list = h('nav', { class: 'hyp-list', 'aria-label': '가설 목록' },
    ov.hypotheses.map((x) => h('a', { class: 'hyp-item', href: `#/packet/${x.id}`, 'aria-current': x.id === hid ? 'true' : null },
      h('span', { class: 'hyp-id' }, x.id), h('span', { class: 'hn' }, x.name),
      h('span', { class: 'hm' }, h('span', { class: 'chip' }, `신호 ${x.n_signals}`), h('span', { class: 'chip' }, `출처 ${x.n_sources}`),
        x.unverified ? h('span', { class: 'chip draft' }, `◌ 미검증 연결 ${x.unverified}`) : h('span', { class: 'chip ok' }, '✓ 모두 검증')))));
  const detail = h('div', { class: 'packet-main' });
  const side = h('aside', { class: 'side-col', 'aria-label': '이웃 변수와 순환' });
  root.append(h('div', { class: 'packet' }, list, detail, side));

  let p;
  try { p = await api.packet(hid); } catch (e) {
    detail.append(stateView('error', '이 가설을 불러오지 못했습니다', e.message, h('button', { class: 'btn primary', type: 'button', onclick: () => location.reload() }, '다시 시도')));
    return root;
  }
  const hy = p.hypothesis, loops = byId(cld.loops || []);
  detail.append(
    h('div', null, h('span', { class: 'hyp-id' }, hy.id), h('h2', { class: 'hyp-title' }, hy.name),
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;align-items:center' },
        h('span', { class: 'chip' }, term('성숙도'), ' · ', hy.maturity || '미정'),
        h('span', { class: 'muted small' }, `근거 기간 ${fmtDate(hy.first_date)} – ${fmtDate(hy.last_date)}`),
        h('a', { class: 'btn small', href: `#/wheel/${hy.id}` }, '이 이슈의 미래전개도 →'))),
    p.megatrends ? h('section', { class: 'callout none pk-mt', 'aria-label': '상위 메가트렌드' }, h('div', { class: 'ci', 'aria-hidden': 'true' }, 'M'),
      h('div', null, h('h3', null, '이 이슈가 놓인 큰 흐름(메가트렌드 후보)'),
        p.megatrends.length
          ? h('ul', { class: 'pk-mtl' }, p.megatrends.map((m) => h('li', null, h('a', { href: '#/megatrend' }, m.name), ' ', h('span', { class: 'mt-str ' + (m.strength === '직접' ? 'd' : 'i') }, trData(m.strength)), h('div', { class: 'small muted' }, m.reason))))
          : h('div', { class: 'small' }, '연결된 메가트렌드 후보가 없습니다.'),
        h('div', { class: 'small muted' }, 'AI가 제안한 후보이며 사람이 확인하지 않았습니다.'))) : document.createComment(''),
    p.counter_evidence_flag
      ? h('section', { class: 'callout counter', 'aria-label': '반증 표시' }, h('div', { class: 'ci', 'aria-hidden': 'true' }, '!'),
          h('div', null, h('h3', null, '반증 표시 — 이 가설과 어긋나는 관측이 있습니다'),
            h('div', { class: 'small' }, '아래 연결에는 ', term('반증'), '이 붙어 있습니다. 가설을 읽을 때 함께 고려해 주세요.'),
            h('ul', null, (p.counter_evidence || []).map((c) => h('li', null, c.text, ' ', c.edge_id ? h('a', { href: `#/cld/edge/${c.edge_id}` }, `연결 ${c.edge_id} 보기`) : null)))))
      : h('section', { class: 'callout none', 'aria-label': '반증 표시' }, h('div', { class: 'ci', 'aria-hidden': 'true' }, 'i'),
          h('div', null, h('h3', null, '수집된 반증이 아직 없습니다'), h('div', { class: 'small' }, '‘반증이 없다’가 아니라 ‘아직 찾지 못했다’일 수 있습니다. 반증을 찾는 일은 따로 필요합니다.'))),
    h('p', { class: 'narr' }, hy.narrative),
    h('div', { class: 'twocol' },
      h('div', { class: 'card' }, h('h3', null, '이런 관측이 나오면 가설을 의심합니다'), h('p', { style: 'margin:0' }, hy.disconfirm || '지정되지 않음')),
      h('div', { class: 'card' }, h('h3', null, '지켜볼 지표'), indicators(hy.indicators))),
    h('section', null,
      h('h3', { class: 'sec-title' }, term('근거 신호'), h('span', { class: 'count' }, `${p.signals.length}건 · 눌러서 출처 보기`)),
      p.signals.length ? h('div', null, p.signals.map((s, i) => signal(s, `${hid}-${i}`))) : stateView('empty', '근거 신호가 없습니다', '이 가설에 연결된 신호가 아직 없습니다.')));

  side.append(
    h('section', { class: 'card' }, h('h3', { class: 'sec-title' }, '이 가설이 근거하는 변수', h('span', { class: 'count' }, p.variables.length)),
      p.variables.map((v) => h('a', { class: 'rowlink', href: `#/cld/node/${v.id}`, title: v.definition }, v.name, h('span', { class: 'ev' }, `신호 ${v.n_evidence}`)))),
    h('section', { class: 'card' }, h('h3', { class: 'sec-title' }, '이웃 변수', h('span', { class: 'count' }, '이 가설 바깥에서 이어진 변수')),
      p.neighbors.length ? p.neighbors.map((n) => h('a', { class: 'rowlink', href: `#/cld/edge/${n.edge_id}` }, h('span', { class: 'rel' }, n.relation), n.name, polBadge(n.polarity)))
        : h('p', { class: 'muted small' }, '이어진 이웃 변수가 없습니다.'),
      h('p', { class: 'muted small', style: 'margin:8px 0 0' }, '‘원인’은 이 가설의 변수에 영향을 주는 쪽, ‘결과’는 영향을 받는 쪽입니다. ', term('극성', '극성'), ' 기호는 영향의 방향입니다.')),
    h('section', { class: 'card' }, h('h3', { class: 'sec-title' }, '포함된 순환', h('span', { class: 'count' }, (p.loops || []).length)),
      (p.loops || []).length ? h('div', { style: 'display:grid;gap:8px' }, p.loops.map((id) => { const l = loops[id]; return l
        ? h('a', { class: 'rowlink', href: `#/cld/loop/${id}`, style: 'align-items:flex-start' }, h('span', { class: `chip ${l.type === 'R' ? 'r' : 'b'}` }, loopLabel(l)), h('span', null, l.label))
        : h('span', { class: 'chip' }, id); }))
        : h('p', { class: 'muted small' }, '이 가설과 이어진 순환이 없습니다.'),
      h('p', { class: 'muted small', style: 'margin:8px 0 0' }, term('강화 순환(R)'), ' · ', term('균형 순환(B)'))));
  return root;
}

function indicators(x) {
  const a = Array.isArray(x) ? x : x ? String(x).split(/[;\n]/).map((s) => s.trim()).filter(Boolean) : [];
  return a.length ? h('ul', null, a.map((i) => h('li', null, i))) : h('span', { class: 'muted' }, '지정되지 않음');
}
// 출처 문자열 → 한 줄에 출처 하나. 같은 주소만 따로 붙은 줄은 앞 줄에 이미 있으면 버린다.
export function sourceList(raw) {
  const lines = String(raw || '').split(/\n+/).map((x) => x.trim()).filter(Boolean);
  const out = lines.filter((l) => !(/^https?:\/\/\S+$/.test(l) && lines.some((o) => o !== l && o.includes(l))));
  return (out.length ? out : lines).map((l) => l.replace(/\*/g, ''));
}
export function srcItem(t) {
  const m = t.match(/^(.*?)(https?:\/\/[^\s\]]+)(.*)$/);
  if (!m) return h('li', null, t);
  const url = m[2].replace(/[).,]+$/, '');
  return h('li', null, m[1], h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, url), m[3].slice(m[2].length - url.length));
}
function signal(s, key) {
  const bid = `sig-${key}`, pid = `${bid}-body`, src = sourceList(s.source);
  const body = h('div', { class: 'body', id: pid, hidden: true, role: 'region', 'aria-labelledby': bid },
    h('div', { class: 'src-h' }, `출처 ${src.length}건`), h('ul', { class: 'src-list' }, src.map(srcItem)));
  const btn = h('button', { type: 'button', id: bid, 'aria-expanded': 'false', 'aria-controls': pid, onclick() {
    const open = btn.getAttribute('aria-expanded') === 'true';
    btn.setAttribute('aria-expanded', String(!open)); body.hidden = open;
  } },
    h('span', { class: 'caret', 'aria-hidden': 'true' }, '▶'),
    h('span', { class: 'st' }, s.name),
    h('span', { class: 'sm' }, h('span', { class: 'chip' }, s.type), h('time', null, fmtDate(s.date)), h('span', { class: 'src-hint' }, '눌러서 출처 보기')),
    h('span', { class: 'sd' }, s.content || '설명이 없습니다.'));
  return h('article', { class: 'sig' }, btn, body);
}
