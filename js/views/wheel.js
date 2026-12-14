import { signalCards } from '../sigcard.js';
import { api, MOCK } from '../api.js';
import { h, clear, pageHead, stateView, statusChip } from '../util.js';
import { layoutWheel, routeLink, NW } from '../wheel_layout.js';
import { getTheme, themeQ } from '../theme.js';
import { savePng, stamp, today } from '../snapshot.js';

const S = (tag, a, ...k) => h('svg:' + tag, a, ...k);
const LH = 17;
let VIEW = 'card';   // 'bubble' | 'card'
const RING_NAME = ['', '1차', '2차', '3차'];
const KIND = {
  observed: { tag: '● 발생', name: '발생' },
  inferred: { tag: '◇ 추론·미검증', name: '추론' },
  human: { tag: '✎ 사람 추가', name: '사람 추가' },
};
const fmtD = (d) => { const f = (x) => (/^\d{8}$/.test(x) ? `${x.slice(0, 4)}.${x.slice(4, 6)}.${x.slice(6)}` : x); const a = String(d || '').split(/\s*,\s*/).filter(Boolean); return a.length ? f(a[0]) + (a.length > 1 ? ` 외 ${a.length - 1}` : '') : ''; };

/* ── 화면 ────────────────────────────────────────── */
export async function render(params) {
  const ov = await api.overview();
  const hyps = ov.hypotheses || [];
  const root = h('div');
  root.append(pageHead('4 · 퓨처스 휠', '이 이슈 둘레에서 무슨 일이 일어났고, 무슨 일이 이어질 수 있는가',
    '가운데가 이슈(가설)입니다. 왼쪽은 원인 쪽, 오른쪽은 결과 쪽 사건이고, 위·아래는 인과가 분명하지 않은 연관 사건입니다. 바깥 고리일수록 이슈에서 멀리 떨어진 사건입니다.', null, true));
  if (!hyps.length) { root.append(stateView('empty', '가설이 없습니다', '선택할 가설 데이터가 비어 있습니다.')); return root; }
  const hid = hyps.some((x) => x.id === params[0]) ? params[0] : hyps[0].id;

  const sel = h('select', { id: 'hyp', 'aria-label': '이슈(가설) 고르기', onchange: (e) => { location.hash = `#/wheel/${e.target.value}`; } },
    hyps.map((x) => h('option', { value: x.id, selected: x.id === hid ? '' : null }, `${x.id} · ${x.name}`)));
  const filters = { observed: true, inferred: true, human: true };
  const fbar = h('div', { class: 'seg soft', role: 'group', 'aria-label': '사건 종류 보기' });
  const vwBtns = [['bubble', '버블형'], ['card', '카드형(근거 보기)']].map(([k, t]) => h('button', { type: 'button', 'data-v': k, 'aria-pressed': String(VIEW === k), onclick() { VIEW = k; vwBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === VIEW))); if (data) draw(data, focus); } }, t));
  const toolbar = h('div', { class: 'cld-toolbar' },
    h('div', { class: 'tb-group', style: 'min-width:min(100%,420px);flex:1 1 320px' }, h('label', { for: 'hyp', class: 'tl', style: 'margin:0' }, '이슈(가설) 고르기'), sel),
    h('div', { class: 'tb-group' }, h('span', { class: 'tl' }, '보기 방식'), h('div', { class: 'seg', role: 'group', 'aria-label': '보기 방식' }, vwBtns)),
    h('div', { class: 'tb-group' }, h('span', { class: 'tl' }, '사건 종류 보기'), fbar));
  root.append(toolbar);
  root.append(h('p', { class: 'assume' }, h('b', null, '읽는 법: '), '이 화면의 사건은 에이전트가 만든 초안입니다. ‘추론’ 표시의 점선 사건은 에이전트가 상상한 것으로 근거 신호가 없으며, 사실이 아닙니다. 발생 사건만 신호에 근거합니다.'));

  const holder = h('div'), side = h('div', { class: 'wheel-side' });
  root.append(h('div', { class: 'wheel-wrap' }, holder, side));
  holder.append(h('div', { class: 'skeleton', style: 'height:520px' }));
  let data = null;
  try { data = await api.wheel(hid); } catch (e) { clear(holder).append(stateView('error', '휠을 불러오지 못했습니다', e.message, h('button', { class: 'btn primary', type: 'button', onclick: () => location.reload() }, '다시 시도'))); return root; }
  let focus = null;
  draw(data);
  return root;

  function draw(d, focusId) {
    if (!(d.events || []).length) { clear(holder); clear(side); clear(fbar); holder.append(stateView('empty', '이 가설은 신호가 적어 사건 초안이 없습니다', '퓨처스 휠은 사건 초안이 있는 가설에서만 그려집니다. 다른 가설을 고르거나, 이슈 패킷에서 근거 신호를 볼 수 있습니다.', h('a', { class: 'btn primary', href: `#/packet/${d.center.id}` }, '이 가설의 근거 묶음 보기'))); return; }
    clear(holder); clear(side); clear(fbar);
    const lg = d.legend || {};
    const bub = VIEW === 'bubble';
    const L = layoutWheel(d, { circle: bub });
    const { C, ev, ids } = L;
    // 옮겨 둔 위치(이 브라우저에 저장). 보기 방식(원형·카드)마다 따로 둔다
    const PK = `kg-wheel-pos-${getTheme()}-${hid}-${bub ? 'b' : 'c'}`;
    let saved = {}; try { saved = JSON.parse(localStorage.getItem(PK) || '{}') || {}; } catch (e0) { saved = {}; }
    ev.forEach((e) => { const q = saved[e.id]; if (Array.isArray(q) && q.length === 2 && isFinite(q[0]) && isFinite(q[1])) { e.x = q[0]; e.y = q[1]; } });
    const byKind = (k) => ev.filter((e) => e.kind === k).length;
    ['observed', 'inferred', 'human'].forEach((k) => {
      const b = h('button', { type: 'button', 'aria-pressed': String(filters[k]), onclick: () => { filters[k] = !filters[k]; b.setAttribute('aria-pressed', String(filters[k])); applyFilter(); } }, `${KIND[k].tag.split(' ')[0]} ${KIND[k].name} ${byKind(k)}`);
      fbar.append(b);
    });

    // 경계 상자: 사건이 놓인 범위에 맞춘다
    let x0 = -C.hw, x1 = C.hw, y0 = -C.hh, y1 = C.hh;
    ev.forEach((e) => { x0 = Math.min(x0, e.x - e.hw); x1 = Math.max(x1, e.x + e.hw); y0 = Math.min(y0, e.y - e.hh); y1 = Math.max(y1, e.y + e.hh); });
    for (let r = 1; r <= L.maxRg; r++) { const a = 52 * Math.PI / 180; x1 = Math.max(x1, Math.cos(a) * L.RX[r] + 55); y1 = Math.max(y1, Math.sin(a) * L.RY[r] + 12); }
    const PAD = 24, TOP = 34;
    const bbox = { x: x0 - PAD, y: y0 - PAD - TOP, w: x1 - x0 + PAD * 2, h: y1 - y0 + PAD * 2 + TOP };
    let vb = { ...bbox };

    const svg = S('svg', { class: 'wheel-svg' + (bub ? ' bub' : ''), role: 'group', preserveAspectRatio: 'xMidYMid meet', 'aria-label': `${d.center.name} 중심 퓨처스 휠, 사건 ${ev.length}개` });
    const setVB = () => svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
    setVB();
    svg.style.aspectRatio = `${bbox.w} / ${bbox.h}`;

    // 동심원 = 이슈와의 거리. 사건은 링 위에 놓인다
    const gG = S('g', { 'aria-hidden': 'true' });
    for (let r = 1; r <= L.maxRg; r++) {
      gG.append(S('ellipse', { class: 'ring-guide', cx: 0, cy: 0, rx: L.RX[r], ry: L.RY[r] }));
      const a = 52 * Math.PI / 180, lx = Math.cos(a) * L.RX[r], ly = Math.sin(a) * L.RY[r];
      gG.append(S('text', { class: 'ring-label', x: lx, y: ly, 'text-anchor': 'middle' }, r === 1 ? '거리 1 (가까움)' : r === 2 ? '거리 2' : '거리 3 이상 (멂)'));
    }
    const dirY = bbox.y + 22;
    gG.append(S('text', { class: 'dir-label', x: x0, y: dirY }, '← 원인 쪽'), S('text', { class: 'dir-label', x: x1, y: dirY, 'text-anchor': 'end' }, '결과 쪽 →'),
      S('text', { class: 'dir-label sub', x: (x0 + x1) / 2, y: dirY, 'text-anchor': 'middle' }, '동심원 = 이슈와의 거리 · 위·아래 = 인과가 불분명한 연관'));
    svg.append(gG);

    const headD = (x, y, ang) => { const s = 12, w = 6, c = Math.cos(ang), n = Math.sin(ang); return `M${x},${y} L${x - c * s - n * w},${y - n * s + c * w} L${x - c * s + n * w},${y - n * s - c * w} Z`; };
    const gL = S('g'), gN = S('g'); svg.append(gL, gN);
    const linkEls = [], allNodes = [C, ...ev];
    // 선의 모양은 사건 위치에서 다시 계산한다(사건을 옮기면 선이 따라온다)
    function calcLink(le) {
      const rt = routeLink(le.a, le.b, allNodes);
      const angE = Math.atan2(rt.e[1] - rt.q[1], rt.e[0] - rt.q[0]), angS = Math.atan2(rt.s[1] - rt.q[1], rt.s[0] - rt.q[0]);
      const sh = (p, an, k) => [p[0] - Math.cos(an) * k, p[1] - Math.sin(an) * k];
      const ls = le.assoc ? sh(rt.s, angS, 10) : rt.s, lend = sh(rt.e, angE, 10);
      le.hitP.setAttribute('d', `M${rt.s[0]},${rt.s[1]} Q${rt.q[0]},${rt.q[1]} ${rt.e[0]},${rt.e[1]}`);
      le.ln.setAttribute('d', `M${ls[0]},${ls[1]} Q${rt.q[0]},${rt.q[1]} ${lend[0]},${lend[1]}`);
      le.hd.setAttribute('d', headD(rt.e[0], rt.e[1], angE));
      if (le.hs) le.hs.setAttribute('d', headD(rt.s[0], rt.s[1], angS));
      le.g.setAttribute('data-hit', rt.hit);
    }
    d.links.forEach((l) => {
      const a = ids[l.src], b = ids[l.dst]; if (!a || !b) return;
      const assoc = l.rel === 'assoc';
      const g = S('g', { class: `link ${assoc ? 'assoc' : 'causal'}`, tabindex: '0', role: 'button', 'data-link': l.id, 'data-rel': l.rel, 'data-src': l.src, 'data-dst': l.dst,
        'aria-label': `${assoc ? '상관·인과 불명확(양방향)' : '인과(한 방향)'} 연결: ${a.label || '이슈'} ${assoc ? '↔' : '→'} ${b.label || '이슈'}` });
      const le = { l, g, a, b, assoc, hitP: S('path', { class: 'hit' }), ln: S('path', { class: 'ln' }), hd: S('path', { class: 'head head-dst' }), hs: assoc ? S('path', { class: 'head head-src' }) : null };
      g.append(le.hitP, le.ln, le.hd); if (le.hs) g.append(le.hs);
      calcLink(le);
      const pick = () => select({ link: l });
      g.addEventListener('click', (e) => { e.stopPropagation(); pick(); });
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
      gL.append(g); linkEls.push(le);
    });

    // 사건 노드
    const nodeEls = {};
    let justDragged = false;
    const toSvg = (pt) => { const q = new DOMPoint(pt.clientX, pt.clientY).matrixTransform(svg.getScreenCTM().inverse()); return { x: q.x, y: q.y }; };
    ev.forEach((e) => {
      const k = e.kind, w = e.hw * 2, hgt = e.hh * 2;
      const g = S('g', { class: `en ${k}${bub ? ' bubble r' + e.rg : ''}`, transform: `translate(${e.x},${e.y})`, tabindex: '0', role: 'button', 'data-id': e.id, 'data-kind': k,
        'aria-label': `${KIND[k].name} 사건: ${e.label}${e.date ? ', ' + fmtD(e.date) : ''}${k === 'observed' ? `, 신호 ${e.signal_ids.length}건` : k === 'inferred' ? ', 근거 신호 없음, 추론' : ''}` });
      if (bub) {
        const nl = e.lines.length, y0 = -((nl + 2) * 18) / 2;
        g.append(S('circle', { class: 'box', r: e.hw }));
        g.append(S('text', { class: 'tg', x: 0, y: y0 + 14, 'text-anchor': 'middle' }, `${RING_NAME[e.rg]} · ${KIND[k].name}`));
        e.lines.forEach((t2, i) => g.append(S('text', { class: 't', x: 0, y: y0 + 18 + (i + 1) * 18 - 4, 'text-anchor': 'middle' }, t2)));
        g.append(S('text', { class: 'mt', x: 0, y: y0 + (nl + 2) * 18 - 4, 'text-anchor': 'middle' }, k === 'observed' ? `신호 ${e.signal_ids.length}건` : k === 'inferred' ? '근거 없음' : '사람 입력'));
      } else {
      g.append(S('rect', { class: 'box', x: -w / 2, y: -hgt / 2, width: w, height: hgt, rx: k === 'human' ? 18 : 6 }));
      g.append(S('text', { class: 'tg', x: -w / 2 + 9, y: -hgt / 2 + 16 }, KIND[k].tag));
      e.lines.forEach((t2, i) => g.append(S('text', { class: 't', x: 0, y: -hgt / 2 + 22 + (i + 1) * LH - 3, 'text-anchor': 'middle' }, t2)));
      const my = hgt / 2 - 8;
      if (k === 'observed') {
        g.append(S('text', { class: 'mt', x: -w / 2 + 9, y: my }, fmtD(e.date)));
        const chip = S('g', { class: 'schip', tabindex: '0', role: 'button', 'aria-label': `신호 ${e.signal_ids.length}건 원문 보기` });
        chip.append(S('rect', { x: w / 2 - 64, y: -hgt / 2 + 4, width: 58, height: 18, rx: 9 }), S('text', { x: w / 2 - 35, y: -hgt / 2 + 17, 'text-anchor': 'middle' }, `신호 ${e.signal_ids.length}건`));
        const open = (ev2) => { ev2.stopPropagation(); select({ ev: e, open: true }); };
        chip.addEventListener('click', open);
        chip.addEventListener('keydown', (e2) => { if (e2.key === 'Enter' || e2.key === ' ') { e2.preventDefault(); open(e2); } });
        g.append(chip);
      } else if (k === 'inferred') g.append(S('text', { class: 'mt', x: -w / 2 + 9, y: my }, '근거 신호 없음'));
      else g.append(S('text', { class: 'mt', x: -w / 2 + 9, y: my }, '사람이 입력'));
      }
      const pick = () => select({ ev: e });
      g.addEventListener('click', (e3) => { e3.stopPropagation(); if (justDragged) return; pick(); });
      g.addEventListener('pointerdown', (pe) => {
        if (pe.button || pe.target.closest('.schip')) return;
        const p0 = toSvg(pe), off = [e.x - p0.x, e.y - p0.y], start = [pe.clientX, pe.clientY]; let moved = false;
        const mv = (m) => {
          if (!moved && Math.hypot(m.clientX - start[0], m.clientY - start[1]) < 5) return;
          if (!moved) { moved = true; g.setPointerCapture(pe.pointerId); }
          const q = toSvg(m); e.x = q.x + off[0]; e.y = q.y + off[1];
          g.setAttribute('transform', `translate(${e.x},${e.y})`); linkEls.forEach(calcLink);
        };
        const up = () => {
          g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up);
          if (!moved) return;
          saved[e.id] = [Math.round(e.x), Math.round(e.y)]; try { localStorage.setItem(PK, JSON.stringify(saved)); } catch (e4) { /* 저장 불가 */ }
          justDragged = true; setTimeout(() => { justDragged = false; }, 60); resetBtn.hidden = false;
        };
        g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
      });
      g.addEventListener('keydown', (k2) => { if (k2.key === 'Enter' || k2.key === ' ') { k2.preventDefault(); pick(); } });
      g.addEventListener('mouseenter', () => paint(hotOf(e.id)));
      g.addEventListener('mouseleave', () => paint(selHot));
      g.addEventListener('focus', () => paint(hotOf(e.id)));
      g.addEventListener('blur', () => paint(selHot));
      gN.append(g); nodeEls[e.id] = g;
    });
    // 중심(이슈)
    const cg = S('g', { class: 'center', tabindex: '0', role: 'button', 'aria-label': `이슈: ${d.center.name}` });
    cg.append(bub ? S('circle', { class: 'c-el', r: C.hw }) : S('ellipse', { class: 'c-el', cx: 0, cy: 0, rx: C.hw, ry: C.hh }), S('text', { class: 'c-tag', x: 0, y: bub ? -(C.lines.length * 12) - 18 : -C.hh + 24, 'text-anchor': 'middle' }, '이슈'));
    C.lines.forEach((t2, i) => cg.append(S('text', { class: 'c-t', x: 0, y: -(C.lines.length - 1) * 11 + i * 22 + (bub ? 7 : 18), 'text-anchor': 'middle' }, t2)));
    cg.addEventListener('click', (e3) => { e3.stopPropagation(); select({ center: true }); });
    cg.addEventListener('keydown', (k2) => { if (k2.key === 'Enter' || k2.key === ' ') { k2.preventDefault(); select({ center: true }); } });
    cg.addEventListener('mouseenter', () => paint(hotOf(C.id)));
    cg.addEventListener('mouseleave', () => paint(selHot));
    gN.append(cg);

    // 강조: 연결된 사건·선만 진하게, 나머지는 흐리게 (호버·키보드 초점·선택 공통)
    let selHot = null;
    const hotOf = (id) => { const nodes = new Set([id]), links = new Set(); linkEls.forEach(({ l }) => { if (l.src === id || l.dst === id) { links.add(l.id); nodes.add(l.src); nodes.add(l.dst); } }); return { nodes, links }; };
    function paint(hot) {
      svg.classList.toggle('has-sel', !!hot);
      Object.entries(nodeEls).forEach(([id, g]) => g.classList.toggle('hot', !!hot && hot.nodes.has(id)));
      cg.classList.toggle('hot', !!hot && hot.nodes.has(C.id));
      linkEls.forEach(({ l, g }) => g.classList.toggle('sel', !!hot && hot.links.has(l.id)));
    }

    // 줌 · 맞춤
    const zoomBy = (f) => { const cx = vb.x + vb.w / 2, cy = vb.y + vb.h / 2; vb = { x: cx - (vb.w * f) / 2, y: cy - (vb.h * f) / 2, w: vb.w * f, h: vb.h * f }; setVB(); };
    const zb = h('div', { class: 'zoom-ctl' },
      h('button', { type: 'button', class: 'iconbtn', 'aria-label': '확대', title: '확대', onclick: () => zoomBy(1 / 1.25) }, '+'),
      h('button', { type: 'button', class: 'iconbtn', 'aria-label': '축소', title: '축소', onclick: () => zoomBy(1.25) }, '−'),
      h('button', { type: 'button', class: 'iconbtn', 'aria-label': '전체 보기', title: '전체 보기', onclick: () => { vb = { ...bbox }; setVB(); } }, '⌂'));
    const resetBtn = h('button', { type: 'button', class: 'btn small', 'data-act': 'reset-pos', hidden: Object.keys(saved).length ? null : '', title: '옮긴 사건 위치를 지우고 자동 배치로 돌립니다', onclick: () => { try { localStorage.removeItem(PK); } catch (e5) { /* 무시 */ } draw(d); } }, '배치 되돌리기');
    const snap = h('button', { type: 'button', class: 'btn small', 'data-act': 'snap', title: '지금 보는 휠을 그림 파일(PNG)로 저장합니다', onclick: async (be) => {
      const b = be.currentTarget; b.disabled = true; const t0 = b.textContent; b.textContent = '저장 중…';
      try {
        await savePng(svg, { title: `퓨처스 휠 · ${d.center.name}`, sub: `주제 ${getTheme()} · 사건 ${ev.length}개 · ${today()}`, filename: `wheel_${getTheme()}_${stamp()}.png`,
          legend: bub ? ['테두리: 굵은 초록 = 1차 파급(이슈 바로 다음), 주황 = 2차, 가는 먹색 = 3차 이상', '점선 = 추론(에이전트 상상, 근거 신호 없음·미검증) · 짧은 점선 = 사람이 직접 입력 · 왼쪽 원인 → 가운데 → 오른쪽 결과']
            : ['실선 상자 = 발생(신호 근거) · 점선 = 추론(에이전트 상상, 미검증) · 둥근 점선 = 사람 추가', '화살표는 원인에서 결과로 한 방향, 양쪽 화살표는 상관·불명확'] });
        b.textContent = '저장됨 ✓';
      } catch (e) { b.textContent = '저장 실패'; console.warn(e); }
      setTimeout(() => { b.textContent = t0; b.disabled = false; }, 1800);
    } }, '사진 저장');
    let drag = null;
    svg.addEventListener('pointerdown', (e) => { if (e.target.closest('.en,.link,.center')) return; const r = svg.getBoundingClientRect(); drag = { x: e.clientX, y: e.clientY, vb: { ...vb }, k: Math.max(vb.w / r.width, vb.h / r.height) }; svg.setPointerCapture(e.pointerId); svg.classList.add('panning'); });
    svg.addEventListener('pointermove', (e) => { if (!drag) return; vb.x = drag.vb.x - (e.clientX - drag.x) * drag.k; vb.y = drag.vb.y - (e.clientY - drag.y) * drag.k; setVB(); });
    const endDrag = () => { drag = null; svg.classList.remove('panning'); };
    svg.addEventListener('pointerup', endDrag); svg.addEventListener('pointercancel', endDrag);
    svg.addEventListener('wheel', (e) => { if (!(e.ctrlKey || e.metaKey)) return; e.preventDefault(); zoomBy(e.deltaY > 0 ? 1.12 : 1 / 1.12); }, { passive: false });
    svg.addEventListener('click', () => select({}));

    // 범례(항상 보임)
    const lgSvg = (...k) => S('svg', { width: 58, height: 30, viewBox: '0 0 58 30', 'aria-hidden': 'true' }, ...k);
    const cardLegend = h('div', { class: 'wlegend', role: 'group', 'aria-label': '범례' },
      h('div', { class: 'wl' }, lgSvg(S('rect', { x: 3, y: 4, width: 52, height: 22, rx: 4, fill: 'var(--surface)', stroke: 'var(--graph)', 'stroke-width': 2.2 })), h('span', null, h('b', null, '● 발생'), lg.observed || '발생(신호 근거)', ' · 실선 · 날짜·신호 수')),
      h('div', { class: 'wl' }, lgSvg(S('rect', { x: 3, y: 4, width: 52, height: 22, rx: 4, fill: 'var(--surface-2)', stroke: 'var(--ink-2)', 'stroke-width': 2, 'stroke-dasharray': '6 4' })), h('span', null, h('b', null, '◇ 추론'), lg.inferred || '추론(에이전트 상상, 미검증)', ' · 점선')),
      h('div', { class: 'wl' }, lgSvg(S('rect', { x: 3, y: 4, width: 52, height: 22, rx: 11, fill: 'var(--human-soft)', stroke: 'var(--human-line)', 'stroke-width': 2.4, 'stroke-dasharray': '1 4', 'stroke-linecap': 'round' })), h('span', null, h('b', null, '✎ 사람'), lg.human || '사람 추가', ' · 둥근 점선')),
      h('div', { class: 'wl' }, lgSvg(S('line', { x1: 4, y1: 15, x2: 46, y2: 15, class: 'lg-ln' }), S('path', { d: 'M52,15 L42,10 L42,20 Z', class: 'lg-head' })), h('span', null, h('b', null, '→ 인과'), '원인에서 결과로 한 방향')),
      h('div', { class: 'wl' }, lgSvg(S('line', { x1: 12, y1: 15, x2: 46, y2: 15, class: 'lg-ln dash' }), S('path', { d: 'M52,15 L42,10 L42,20 Z', class: 'lg-head' }), S('path', { d: 'M6,15 L16,10 L16,20 Z', class: 'lg-head' })), h('span', null, h('b', null, '↔ 상관·불명확'), '인과가 분명하지 않아 양쪽 화살표')));

    const bl = (cls, dash, t, sub2) => h('div', { class: 'wl' }, S('svg', { width: 34, height: 34, viewBox: '0 0 34 34', 'aria-hidden': 'true' }, S('circle', { class: 'lgc ' + cls, cx: 17, cy: 17, r: 13, 'stroke-dasharray': dash || null })), h('span', null, h('b', null, t), sub2));
    const bubLegend = h('div', { class: 'wlegend bubleg', role: 'group', 'aria-label': '범례' },
      bl('r1', '', '1차 파급', '굵은 초록 테두리 · 이슈 바로 다음'), bl('r2', '', '2차 파급', '주황 테두리'), bl('r3', '', '3차 이상', '가는 먹색 테두리'),
      bl('r2 inf', '6 4', '추론(점선)', '에이전트 상상 · 근거 신호 없음'), bl('r2 hum', '1 4.5', '사람 추가(점)', '사람이 직접 입력'),
      h('div', { class: 'wl' }, lgSvg(S('line', { x1: 4, y1: 15, x2: 54, y2: 15, class: 'lg-ln' })), h('span', null, h('b', null, '연결선'), '화살표는 선택하면 나타남 · 왼쪽 원인 → 가운데 → 오른쪽 결과')));
    const legend = bub ? bubLegend : cardLegend;
    const sub = h('div', { class: 'wheel-head' }, h('span', { class: 'chip', style: 'background:var(--brand);color:var(--on-brand);border-color:transparent' }, '이슈'), h('b', { style: 'flex:1 1 260px' }, d.center.name), resetBtn, snap, zb);
    holder.append(h('div', { class: 'card wheel-card' }, sub, h('p', { class: 'wheel-nar' }, oneLine(d.center.narrative)), legend, h('div', { class: 'wheel-stage' }, svg)));
    const detail = h('section', { class: 'card detail', 'aria-label': '선택한 항목', 'aria-live': 'polite' });
    side.append(detail, formBox(d));

    function applyFilter() {
      ev.forEach((e) => nodeEls[e.id].classList.toggle('off', !filters[e.kind]));
      const vis = (id) => id === C.id || filters[ids[id]?.kind];
      linkEls.forEach(({ l, g }) => g.classList.toggle('off', !(vis(l.src) && vis(l.dst))));
    }
    function select(s) {
      Object.values(nodeEls).forEach((g) => g.classList.remove('sel'));
      cg.classList.remove('sel');
      if (s.ev) { nodeEls[s.ev.id].classList.add('sel'); selHot = hotOf(s.ev.id); }
      else if (s.center) { cg.classList.add('sel'); selHot = hotOf(C.id); }
      else if (s.link) { selHot = { nodes: new Set([s.link.src, s.link.dst]), links: new Set([s.link.id]) }; }
      else selHot = null;
      paint(selHot);
      focus = s.ev ? s.ev.id : null;
      const pv = side.querySelector('#parent'); if (pv && s.ev) pv.value = s.ev.id;
      const nd = detailBox(d, ids, s);
      detail.replaceChildren(...nd.childNodes);
    }
    select({});
    applyFilter();
    if (focusId && nodeEls[focusId]) select({ ev: ids[focusId] });
  }

  function formBox(d) {
    const parent = h('select', { id: 'parent', name: 'parent' }, h('option', { value: '' }, `이슈: ${d.center.name}`), d.events.map((e) => h('option', { value: e.id }, `${KIND[e.kind].name} ▸ ${e.label}`)));
    const dir = (v, t, on) => h('label', { class: 'rad' }, h('input', { type: 'radio', name: 'dir', value: v, checked: on ? '' : null }), t);
    const text = h('input', { type: 'text', id: 'etext', maxlength: '80', required: '', placeholder: '예: 지방정부가 유치 인센티브를 늘린다' });
    const msg = h('div', { role: 'status', 'aria-live': 'polite' });
    const btn = h('button', { class: 'btn primary', type: 'submit' }, '사건 추가');
    const form = h('form', { novalidate: '', onsubmit: async (ev) => {
      ev.preventDefault(); const t = text.value.trim();
      if (!t) { clear(msg).append(h('div', { class: 'toast err' }, '사건 내용을 한 줄 적어 주세요.')); text.focus(); return; }
      const direction = form.querySelector('input[name=dir]:checked').value;
      btn.disabled = true; clear(msg);
      try {
        const nd = await api.addEvent(d.center.id, parent.value || null, t, direction);
        data = nd && nd.events ? nd : await api.wheel(d.center.id);
        const fresh = data.events.filter((e) => e.kind === 'human').slice(-1)[0];
        draw(data, fresh?.id);
        const m2 = side.querySelector('[role=status]'); m2 && m2.append(h('div', { class: 'toast ok' }, '사람 사건으로 저장했습니다.' + (MOCK ? ' (예시 모드: 이 브라우저에만 저장)' : '')));
      } catch (e) { btn.disabled = false; msg.append(h('div', { class: 'toast err', role: 'alert' }, e.message)); window.alert(e.message); }
    } },
      h('div', { class: 'field' }, h('label', { for: 'parent' }, '어느 사건에 이어 붙일까요?'), parent),
      h('fieldset', { class: 'field dirset' }, h('legend', null, '이어 붙이는 방향'), dir('out', '결과로: 선택한 사건 → 새 사건', true), dir('in', '원인으로: 새 사건 → 선택한 사건', false)),
      h('div', { class: 'field' }, h('label', { for: 'etext' }, '추가할 사건(한 줄)'), text),
      btn, msg);
    return h('section', { class: 'card', 'aria-label': '사건 추가' }, h('h3', { class: 'sec-title' }, '✎ 사건 추가'),
      h('p', { class: 'muted small', style: 'margin-top:0' }, '추가한 사건은 ‘사람 추가’로 따로 표시되며 신호 근거나 에이전트 검증과 무관합니다.'), form);
  }
}

const fmtAll = (d) => String(d).split(/\s*,\s*/).map((x) => (/^\d{8}$/.test(x) ? `${x.slice(0, 4)}.${x.slice(4, 6)}.${x.slice(6)}` : x)).join(', ');
const oneLine = (t) => { const s = String(t || ''); const m = s.match(/^.*?[.。]\s/); return (m ? m[0] : s).trim(); };

function detailBox(d, ids, s) {
  const box = h('section');
  box.append(h('h3', { class: 'sec-title' }, '선택한 항목'));
  if (s.center) {
    box.append(h('p', { class: 'dt-name' }, d.center.name), h('span', { class: 'chip' }, '이슈(가설) ' + d.center.id), h('p', { class: 'dt-nar' }, d.center.narrative || ''),
      h('p', { class: 'muted small' }, `연결된 사건 ${d.events.length}개 (발생 ${d.events.filter((e) => e.kind === 'observed').length} · 추론 ${d.events.filter((e) => e.kind === 'inferred').length} · 사람 ${d.events.filter((e) => e.kind === 'human').length})`),
      h('p', null, h('a', { href: `#/packet/${d.center.id}` }, '이 가설의 근거 묶음 보기 →')));
    return box;
  }
  if (s.link) {
    const l = s.link, a = ids[l.src], b = ids[l.dst], nm = (n) => (n.label || d.center.name);
    box.append(h('p', { class: 'dt-name' }, nm(a), l.rel === 'assoc' ? ' ↔ ' : ' → ', nm(b)),
      h('div', { class: 'chips' }, h('span', { class: 'chip' }, l.rel === 'assoc' ? '↔ 상관·인과 불명확' : '→ 인과(한 방향)'), statusChip(l.status)),
      h('p', { class: 'dt-nar' }, h('b', null, '왜 이어졌나: '), l.mechanism || '기전 설명이 없습니다.'),
      l.rel === 'assoc' ? h('p', { class: 'muted small' }, '함께 움직이지만 어느 쪽이 원인인지 분명하지 않아 양쪽 화살표로 그렸습니다.') : null);
    return box;
  }
  if (s.ev) {
    const e = s.ev;
    box.append(h('p', { class: 'dt-name' }, e.label),
      h('div', { class: 'chips' }, h('span', { class: `chip k-${e.kind}` }, KIND[e.kind].tag), e.date ? h('span', { class: 'chip' }, '날짜 ' + fmtAll(e.date)) : null,
        h('span', { class: 'chip' }, `${e.ring >= 3 ? '3고리 이상' : e.ring + '고리'} · ${{ cause: '원인 쪽', effect: '결과 쪽', assoc: '연관' }[e.side] || ''}`)),
      e.note ? h('p', { class: 'dt-nar' }, e.note) : null);
    if (e.kind === 'observed' && e.signal_ids.length) {
      const list = signalCards(e.signal_ids, { open: !!s.open && e.signal_ids.length === 1 });
      box.append(h('h4', { class: 'sub-h' }, `근거 신호 ${e.signal_ids.length}건`), list);
    } else if (e.kind === 'inferred') box.append(h('p', { class: 'toast err', style: 'margin:10px 0 0' }, '근거 신호 없음 — 에이전트의 추론(상상)입니다. 사실로 읽지 마세요.'));
    else if (e.kind === 'human') box.append(h('p', { class: 'muted small' }, '사람이 직접 추가한 사건입니다. 신호 근거가 없습니다.'));
    const rel = d.links.filter((l) => l.src === e.id || l.dst === e.id);
    if (rel.length) box.append(h('h4', { class: 'sub-h' }, '이 사건의 연결'), h('ul', { class: 'rel' }, rel.map((l) => { const o = ids[l.src === e.id ? l.dst : l.src]; return h('li', null, l.rel === 'assoc' ? '↔ ' : (l.src === e.id ? '→ ' : '← '), o.label || d.center.name); })));
    return box;
  }
  box.append(h('p', { class: 'muted small', style: 'margin:0' }, '사건 상자, 연결선, 가운데 이슈를 누르면 내용이 여기에 보입니다. 발생 사건의 ‘신호 n건’을 누르면 신호 원문을 읽을 수 있습니다.'));
  return box;
}
