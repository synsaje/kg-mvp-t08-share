// 5 · 신호 카드: 주제 안의 모든 근거 신호를 카드로 훑어보는 목록
import { api } from '../api.js';
import { h, pageHead, stateView } from '../util.js';
import { themeQ } from '../theme.js';
import { trData } from '../i18n_data.js';
import { sourceList, srcItem } from './packet.js';

// 유형은 색·아이콘·글자 세 가지로 구분한다
const KIND = {
  '이머징 이슈': { icon: '◆', cls: 'k-em' },
  '약신호': { icon: '◇', cls: 'k-ws' },
};
const kindOf = (t) => KIND[t] || { icon: '●', cls: 'k-etc' };
const domainOf = (raw) => {
  const m = String(raw || '').match(/https?:\/\/(?:www\.)?([^/\s\]]+)/);
  return m ? m[1] : '';
};
const fmtD = (d) => { const k = String(d || '').replace(/\D/g, ''); return k.length === 8 ? `${k.slice(0, 4)}.${k.slice(4, 6)}.${k.slice(6)}` : (d || '날짜 미상'); };
const dkey = (d) => String(d || '').replace(/\D/g, '');

let focusSid = null;
export async function render(params = []) {
  focusSid = params[0] ? decodeURIComponent(params[0]) : null;
  const ov = await api.overview();
  const hyps = ov.hypotheses || [];
  const res = await Promise.allSettled(hyps.map((x) => api.packet(x.id)));
  const map = new Map(); // 신호 id → 카드 자료(한 신호가 여러 가설에 걸릴 수 있다)
  res.forEach((r, i) => {
    if (r.status !== 'fulfilled') return;
    (r.value.signals || []).forEach((s) => {
      const cur = map.get(s.id) || { s, hyps: [] };
      if (!cur.hyps.includes(hyps[i].id)) cur.hyps.push(hyps[i].id);
      map.set(s.id, cur);
    });
  });
  const full = [...map.values()];
  const pick = new Set();
  hyps.forEach((x) => full.filter((c) => c.hyps.includes(x.id)).sort((a, b) => dkey(b.s.date).localeCompare(dkey(a.s.date))).slice(0, 4).forEach((c) => pick.add(c.s.id)));
  const all = full.filter((c) => pick.has(c.s.id)); // 공개본: 가설마다 최신 4건
  const failed = res.filter((r) => r.status !== 'fulfilled').length;
  const root = h('div');
  root.append(pageHead('6 · 신호 카드', '관측된 신호를 카드로 훑어보기',
    '이 주제의 근거 신호 가운데 가설마다 최신 4건만 카드로 모았습니다(공개본은 일부만 보여 줍니다). 전체 신호는 이슈 패킷에서 볼 수 있습니다. 유형·가설·검색어로 좁히고, 카드를 누르면 출처가 펼쳐집니다. 신호는 관측된 사실의 기록이며 전망이 아닙니다.'));
  if (!all.length) { root.append(stateView('empty', '표시할 신호가 없습니다', '이 주제는 아직 준비 중이거나 연결된 신호가 없습니다.')); return root; }

  const hname = Object.fromEntries(hyps.map((x) => [x.id, x.name]));
  const st = { type: '', hid: '', q: '', sort: 'new' };
  const types = [...new Set(all.map((x) => x.s.type))];
  const count = h('span', { class: 'sg-count', 'aria-live': 'polite' });
  const grid = h('div', { class: 'sg-grid' });

  const typeBtns = [['', '전체', all.length], ...types.map((t) => [t, t, all.filter((x) => x.s.type === t).length])].map(([v, label, n]) => {
    const k = v ? kindOf(v) : null;
    const b = h('button', { type: 'button', class: 'sg-seg', 'aria-pressed': String(v === st.type), 'data-type': v,
      onclick: () => { st.type = v; typeBtns.forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.type === v))); draw(); } },
      k ? h('span', { 'aria-hidden': 'true' }, k.icon) : null, `${trData(label)} ${n}`);
    return b;
  });
  const sel = h('select', { id: 'sg-hyp', onchange: (e) => { st.hid = e.target.value; draw(); } },
    h('option', { value: '' }, `가설 전체 (${hyps.length}개)`),
    hyps.map((x) => h('option', { value: x.id }, `${x.id} · ${x.name}`)));
  const q = h('input', { type: 'search', id: 'sg-q', placeholder: '제목·설명·출처에서 찾기', autocomplete: 'off',
    oninput: (e) => { st.q = e.target.value.trim().toLowerCase(); draw(); } });
  const sort = h('select', { id: 'sg-sort', onchange: (e) => { st.sort = e.target.value; draw(); } },
    h('option', { value: 'new' }, '최신순'), h('option', { value: 'old' }, '오래된 순'), h('option', { value: 'name' }, '제목순'));

  root.append(h('section', { class: 'card sg-bar', 'aria-label': '신호 걸러 보기' },
    h('div', { class: 'sg-row' },
      h('div', { class: 'fld' }, h('span', { class: 'lbl' }, '유형'), h('div', { class: 'sg-segs', role: 'group', 'aria-label': '신호 유형' }, typeBtns)),
      h('div', { class: 'fld grow' }, h('label', { class: 'lbl', for: 'sg-hyp' }, '가설'), sel),
      h('div', { class: 'fld grow' }, h('label', { class: 'lbl', for: 'sg-q' }, '검색'), q),
      h('div', { class: 'fld' }, h('label', { class: 'lbl', for: 'sg-sort' }, '정렬'), sort)),
    h('div', { class: 'sg-foot' }, count,
      failed ? h('span', { class: 'muted small' }, ` · 가설 ${failed}개의 신호는 불러오지 못했습니다`) : null)));
  root.append(grid);

  const cardOf = ({ s, hyps: hs }, i) => {
    const k = kindOf(s.type), src = sourceList(s.source), dom = domainOf(s.source);
    const bid = `sgc-${i}`, pid = `${bid}-body`;
    const body = h('div', { class: 'sg-body', id: pid, hidden: true, role: 'region', 'aria-labelledby': bid },
      h('div', { class: 'src-h' }, `출처 ${src.length}건`), h('ul', { class: 'src-list' }, src.map(srcItem)),
      s.source_kind ? h('p', { class: 'muted small', style: 'margin:6px 0 0' }, `수집 경로: ${s.source_kind}`) : null);
    const btn = h('button', { type: 'button', class: 'sg-open', id: bid, 'aria-expanded': 'false', 'aria-controls': pid,
      onclick() { const o = btn.getAttribute('aria-expanded') === 'true'; btn.setAttribute('aria-expanded', String(!o)); body.hidden = o; btn.querySelector('.sg-more').textContent = o ? '출처 보기' : '출처 접기'; } },
      h('span', { class: 'sg-top' }, h('span', { class: `chip sg-kind ${k.cls}` }, h('span', { 'aria-hidden': 'true' }, k.icon), s.type || '유형 미상'), h('time', null, fmtD(s.date))),
      h('span', { class: 'sg-title' }, s.name),
      h('span', { class: 'sg-desc' }, s.content || '설명이 없습니다.'),
      h('span', { class: 'sg-meta' }, h('span', { class: 'sg-dom' }, dom ? `↗ ${dom}` : '출처 주소 없음'), h('span', { class: 'sg-more' }, '출처 보기')));
    const links = h('div', { class: 'sg-links' },
      hs.map((id) => h('span', { class: 'sg-hy' },
        h('b', null, id), ' ',
        h('a', { href: `#/packet/${id}${themeQ()}`, title: hname[id] || id }, '패킷'), ' · ',
        h('a', { href: `#/wheel/${id}${themeQ()}`, title: hname[id] || id }, '휠'))));
    return h('article', { class: 'sg-card', 'data-sid': s.id }, btn, body, links);
  };

  function draw() {
    let rows = all.filter((x) => (!st.type || x.s.type === st.type) && (!st.hid || x.hyps.includes(st.hid))
      && (!st.q || `${x.s.name} ${x.s.content} ${x.s.source}`.toLowerCase().includes(st.q)));
    const dd = (a, b, dir) => (!dkey(a.s.date) - !dkey(b.s.date)) || dir * dkey(a.s.date).localeCompare(dkey(b.s.date)); // 날짜 없는 신호는 항상 맨 뒤
    rows = rows.slice().sort(st.sort === 'name' ? (a, b) => a.s.name.localeCompare(b.s.name, 'ko') : (a, b) => dd(a, b, st.sort === 'old' ? 1 : -1));
    count.textContent = `신호 ${rows.length}건 / 공개 ${all.length}건`;
    grid.replaceChildren(...(rows.length ? rows.map(cardOf)
      : [stateView('empty', '조건에 맞는 신호가 없습니다', '유형·가설을 바꾸거나 검색어를 지워 보세요.')]));
  }
  draw();
  return root;
}

// 상세 패널의 '신호 카드 탭에서 보기'로 들어오면 해당 카드를 펼쳐 보여 준다
export function after(node) {
  if (!focusSid) return;
  const c = [...node.querySelectorAll('.sg-card')].find((x) => x.dataset.sid === focusSid);
  if (!c) return;
  const o = c.querySelector('.sg-open'); if (o.getAttribute('aria-expanded') !== 'true') o.click();
  c.classList.add('sg-focus'); c.scrollIntoView({ block: 'center' });
}
