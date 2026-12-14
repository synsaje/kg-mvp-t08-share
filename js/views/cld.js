import { signalCards } from '../sigcard.js';
import { api } from '../api.js';
import { themeQ, getTheme } from '../theme.js';
import { h, clear, term, pageHead, statusChip, statusInfo, polBadge, polGlyph, lineSample, STATUS, stateView, byId, loopLabel } from '../util.js';
import { savePng, stamp, today } from '../snapshot.js';
import { forceLayout, resolveOverlaps, wrapLabel } from '../layout.js';

const S = (tag, a, ...k) => h('svg:' + tag, a, ...k);
const W = 1000, H = 640;
/* 발행 전 편집: ?edit=1 로 열면 편집 도구가 켜진다. 편집 내용은 이 브라우저(localStorage)에 두고 JSON으로 내보내 web/overrides/cld_Txx.json 에 넣으면 발행 화면에 반영된다. */
const EDIT = new URLSearchParams(location.search).get('edit') === '1';
const LSK = (t) => `kg-cld-edit-${t}`;
const PSK = (t) => `kg-cld-pos-${t}`; // 일반 화면에서 옮긴 위치(이 브라우저에만 저장)
const LAGS = ['즉시', '수주', '수개월', '수년', '미정'];
async function loadOverrides(theme) {
  let o = null;
  if (EDIT) { try { o = JSON.parse(localStorage.getItem(LSK(theme)) || 'null'); } catch (e) { o = null; } }
  if (!o) { try { const r = await fetch(`overrides/cld_${theme}.json`, { cache: 'no-store' }); if (r.ok) o = await r.json(); } catch (e) { o = null; } }
  let mine = {}; try { mine = JSON.parse(localStorage.getItem(PSK(theme)) || '{}') || {}; } catch (e) { mine = {}; }
  return { version: 1, positions: { ...(EDIT ? mine : {}), ...(o?.positions || {}), ...(EDIT ? {} : mine) }, edges: Array.isArray(o?.edges) ? o.edges : [], hidden: Array.isArray(o?.hidden) ? o.hidden : [] };
}
const clampV = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const radius = (n) => 11 + 7 * Math.sqrt(Math.max(n, 0));

export async function render(params) {
  const [cld, ov] = await Promise.all([api.cld(), api.overview()]);
  const ed = await loadOverrides(getTheme());
  const root = h('div');
  root.append(pageHead('3 · 인과순환지도 (CLD)', '변수들이 서로를 어떻게 움직이는가',
    '원은 변수, 화살표는 “원인 → 결과” 연결입니다. 원이 클수록 근거 신호가 많고, 실선일수록 에이전트 검증을 통과한 연결입니다. 자세한 속성은 올려 두거나 눌러서 오른쪽 패널에서 봅니다.', null, true));
  if (!cld.variables?.length) { root.append(stateView('empty', '이 주제의 인과순환지도는 준비 중입니다', `주제 ${getTheme()}에는 아직 변수·연결 초안이 없습니다. 이슈 패킷에서 가설과 근거 신호는 볼 수 있습니다.`, h('a', { class: 'btn primary', href: '#/packet' }, '이슈 패킷 보기'))); return root; }

  const hyps = byId(ov.hypotheses || []);
  const V = byId(cld.variables), E = byId(cld.edges), L = byId(cld.loops || []);
  const edgeLoops = {}, nodeLoops = {};
  (cld.loops || []).forEach((l) => { l.edges.forEach((e) => (edgeLoops[e] ||= []).push(l)); l.nodes.forEach((n) => (nodeLoops[n] ||= []).push(l)); });

  /* 배치 */
  const nodes = cld.variables.map((v) => {
    const lines = wrapLabel(v.name, 9), r = radius(v.n_evidence), lw = Math.max(...lines.map((s) => s.length)) * 12.6 + 6;
    return { id: v.id, v, lines, r, hw: Math.max(r, lw / 2), lh: lines.length * 15 + 6 };
  });
  forceLayout(nodes, cld.edges, { W, H });
  const N = byId(nodes);
  const autoPos = Object.fromEntries(nodes.map((n) => [n.id, [n.x, n.y]]));
  Object.entries(ed.positions).forEach(([id, q]) => { const n = N[id]; if (n && Array.isArray(q) && q.every(Number.isFinite)) { n.x = clampV(q[0], 30, W - 30); n.y = clampV(q[1], 30, H - 50); } });
  nodes.forEach((n) => { n.bx = n.x; n.by = n.y; });
  ed.edges = ed.edges.filter((u) => u && V[u.src] && V[u.dst] && u.src !== u.dst && (u.polarity === '+' || u.polarity === '-')).map((u) => ({ id: String(u.id), src: u.src, dst: u.dst, polarity: u.polarity, lag: u.lag || '미정', mechanism: u.mechanism || '', rel: 'causal', status: '연구자 추가, 미검증', evidence: [], user: true }));
  ed.edges.forEach((u) => { cld.edges.push(u); E[u.id] = u; });
  const hid = new Set(ed.hidden.filter((id) => E[id] && !E[id].user)); // 숨긴 에이전트 연결(원본은 그대로)
  const isHid = (e) => hid.has(e.id), shown = (e) => EDIT || !hid.has(e.id);
  const nHid = () => cld.edges.filter((e) => !e.user && hid.has(e.id)).length;
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* 간선이 따를 순환: 가장 짧은 순환(동률이면 앞선 것) */
  const prim = {};
  (cld.loops || []).forEach((l) => l.edges.forEach((id) => { if (!prim[id] || l.nodes.length < prim[id].nodes.length) prim[id] = l; }));
  /* 순환의 진행 순서(간선을 따라간 노드 순서) */
  const orderOf = (l) => {
    const es = l.edges.map((i) => E[i]).filter(Boolean); if (!es.length) return l.nodes.slice();
    const out = [es[0].src]; let cur = es[0].dst, guard = 0;
    while (cur !== out[0] && guard++ < 40) { out.push(cur); const nx = es.find((x) => x.src === cur && (x.dst === out[0] || !out.includes(x.dst))); if (!nx) break; cur = nx.dst; }
    return out.length === l.nodes.length ? out : l.nodes.slice();
  };

  /* 상태 */
  const st = { add: null, sel: null, hov: null, mode: 'pol', pol: new Set(['+', '-']), stat: new Set(Object.keys(STATUS)), q: '', loop: null };
  const [k0, id0] = [params[0], params[1]];
  if (k0 === 'node' && V[id0]) st.sel = { t: 'node', id: id0 };
  else if (k0 === 'edge' && E[id0]) st.sel = { t: 'edge', id: id0 };
  else if (k0 === 'loop' && L[id0]) { st.loop = id0; st.sel = { t: 'loop', id: id0 }; st.mode = 'loop'; }

  /* SVG 뼈대 */
  const svg = S('svg', { viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': `인과순환지도: 변수 ${cld.variables.length}개, 연결 ${cld.edges.length}개, 순환 ${(cld.loops || []).length}개` });
  const gHalo = S('g'), gEdge = S('g'), gSym = S('g'), gNode = S('g');
  svg.append(S('rect', { x: -2000, y: -2000, width: 5000, height: 5000, fill: 'transparent', 'data-bg': '1' }), gHalo, gEdge, gSym, gNode);
  const eEl = {}, nEl = {}, sEl = {};

  function addEdgeEl(e) {
    const s = statusInfo(e.status), pos = e.polarity === '+';
    const line = S('path', { class: 'line' }), halo = S('path', { class: 'halo' }), hit = S('path', { class: 'hit' }), head = S('path', { class: 'head' });
    if (s.dash) line.setAttribute('stroke-dasharray', s.dash);
    const pb = S('g', { class: 'pb' }, S('circle', { r: 8 }), S('text', null, polGlyph(e.polarity)));
    const lagm = e.lag && e.lag !== '즉시' ? S('path', { class: 'lagmark' }, S('title', null, '시차: ' + e.lag)) : null;
    const ex = e.user ? S('text', { class: 'ex umark', 'text-anchor': 'middle' }, '✎') : e.status === '에이전트 검증 이견' ? S('text', { class: 'ex', 'text-anchor': 'middle', fill: 'var(--warn)' }, '!') : null;
    const g = S('g', { class: `edge ${pos ? 'pos' : 'neg'} ${s.key}${e.user ? ' user' : ''}`, tabindex: '-1' }, hit, line, head, lagm, pb, ex);
    (edgeLoops[e.id] || []).forEach((l) => g.classList.add(l.type === 'R' ? 'lr' : 'lb'));
    g.classList.add(prim[e.id] ? 'inloop' : 'noloop');
    hit.addEventListener('pointerenter', () => hover({ t: 'edge', id: e.id }));
    hit.addEventListener('pointerleave', () => hover(null));
    hit.addEventListener('click', () => select({ t: 'edge', id: e.id }));
    gHalo.append(halo); gEdge.append(g);
    eEl[e.id] = { g, line, halo, hit, head, pb, ex, lag: lagm, haloEl: halo };
    (edgeLoops[e.id] || []).forEach((l) => halo.classList.add(l.type === 'R' ? 'lr' : 'lb'));
    halo.classList.add(pos ? 'pos' : 'neg');
  }
  cld.edges.forEach(addEdgeEl);

  nodes.forEach((n) => {
    const v = n.v, inL = nodeLoops[v.id] || [];
    const lab = S('text', { class: 'lab' }, ...n.lines.map((t, i) => S('tspan', { x: 0, y: n.r + 15 + i * 15 }, t)));
    const mark = inL.length ? S('text', { class: `loopmark ${inL.some((l) => l.type === 'R') ? 'r' : 'b'}`, x: n.r * 0.72, y: -n.r * 0.72 }, [...new Set(inL.map((l) => (l.type === 'R' ? '↻' : '⇄')))].join('')) : null;
    const g = S('g', { class: 'node', tabindex: '0', role: 'button', 'aria-label': `변수 ${v.name}, 근거 신호 ${v.n_evidence}건${inL.length ? ', 순환 ' + inL.map((l) => l.id).join('·') : ''}` },
      S('circle', { class: 'body', r: n.r }), S('text', { class: 'num' }, v.n_evidence), lab, mark);
    inL.forEach((l) => g.classList.add(l.type === 'R' ? 'in-r' : 'in-b'));
    g.addEventListener('pointerenter', () => hover({ t: 'node', id: v.id }));
    g.addEventListener('pointerleave', () => hover(null));
    g.addEventListener('focus', () => hover({ t: 'node', id: v.id }));
    g.addEventListener('blur', () => hover(null));
    g.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); select({ t: 'node', id: v.id }); } });
    enableDrag(g, n);
    gNode.append(g); nEl[v.id] = g;
  });

  const loopCenter = (l) => { const ns = l.nodes.map((i) => N[i]).filter(Boolean); return [ns.reduce((t, n) => t + n.x, 0) / ns.length, ns.reduce((t, n) => t + n.y, 0) / ns.length]; };
  /* 곡률: 순환 간선은 순환 중심에서 바깥쪽으로 볼록(순환 진행 방향), 그 밖은 얕게 */
  function bend(e, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy) || 1, nx = dy / dist, ny = -dx / dist; // 진행 방향의 왼쪽
    const lp = st.loop && L[st.loop].edges.includes(e.id) ? L[st.loop] : prim[e.id];
    if (lp) {
      let sg = 1;
      if (lp.nodes.length > 2) { const [cx, cy] = loopCenter(lp); sg = ((a.x + b.x) / 2 - cx) * nx + ((a.y + b.y) / 2 - cy) * ny >= 0 ? 1 : -1; }
      const k = lp.nodes.length <= 2 ? 0.26 : 0.17;
      return [nx, ny, sg * Math.min(k * dist, 96)];
    }
    return [nx, ny, 0.07 * dist * (e.id.charCodeAt(e.id.length - 1) % 2 ? 1 : -1)];
  }
  function geom(e) {
    const a = N[e.src], b = N[e.dst]; if (!a || !b) return;
    const [nx, ny, off] = bend(e, a, b);
    const cx = (a.x + b.x) / 2 + nx * off, cy = (a.y + b.y) / 2 + ny * off;
    let sd = [cx - a.x, cy - a.y], sl = Math.hypot(...sd) || 1; sd = [sd[0] / sl, sd[1] / sl];
    let ed = [b.x - cx, b.y - cy], el = Math.hypot(...ed) || 1; ed = [ed[0] / el, ed[1] / el];
    const s = [a.x + sd[0] * (a.r + 3), a.y + sd[1] * (a.r + 3)], t = [b.x - ed[0] * (b.r + 4), b.y - ed[1] * (b.r + 4)];
    const d = `M${s[0]},${s[1]} Q${cx},${cy} ${t[0]},${t[1]}`;
    const els = eEl[e.id];
    els.line.setAttribute('d', d); els.hit.setAttribute('d', d); els.halo.setAttribute('d', d);
    const bx = t[0] - ed[0] * 9, by = t[1] - ed[1] * 9, px = -ed[1], py = ed[0];
    els.head.setAttribute('d', `M${t[0]},${t[1]} L${bx + px * 4},${by + py * 4} L${bx - px * 4},${by - py * 4} Z`);
    const m = [0.0784 * s[0] + 0.4032 * cx + 0.5184 * t[0], 0.0784 * s[1] + 0.4032 * cy + 0.5184 * t[1]];
    if (els.lag) { const mx = 0.25 * s[0] + 0.5 * cx + 0.25 * t[0], my = 0.25 * s[1] + 0.5 * cy + 0.25 * t[1], tx = t[0] - s[0], ty = t[1] - s[1], tl = Math.hypot(tx, ty) || 1, ux = tx / tl, uy = ty / tl, vx = -uy, vy = ux, q = (o) => `M${mx + ux * o - vx * 6 + ux * 3},${my + uy * o - vy * 6 + uy * 3} L${mx + ux * o + vx * 6 - ux * 3},${my + uy * o + vy * 6 - uy * 3}`; els.lag.setAttribute('d', q(-3) + ' ' + q(3)); }
    els.pb.setAttribute('transform', `translate(${m[0]},${m[1]})`);
    if (els.ex) { els.ex.setAttribute('x', m[0] + 14); els.ex.setAttribute('y', m[1] - 8); }
  }
  /* 순환 기호: R = 두꺼운 고리, B = 얇은 고리 + 가운데 막대. 노드를 가리지 않는 자리를 찾아 놓는다 */
  function symbolSvg(type, r = 15) {
    const R = type === 'R', ang0 = -62, sweep = 296, rad = (x) => (x * Math.PI) / 180, a1 = rad(ang0 + sweep), a0 = rad(ang0), rr = r - 3;
    const p0 = [rr * Math.cos(a0), rr * Math.sin(a0)], p1 = [rr * Math.cos(a1), rr * Math.sin(a1)], tg = [-Math.sin(a1), Math.cos(a1)], nm = [Math.cos(a1), Math.sin(a1)];
    const hl = 7.5, tip = [p1[0] + tg[0] * 3, p1[1] + tg[1] * 3];
    const head = `M${tip[0] + tg[0] * 5},${tip[1] + tg[1] * 5} L${tip[0] - tg[0] * 2 + nm[0] * hl * .7},${tip[1] - tg[1] * 2 + nm[1] * hl * .7} L${tip[0] - tg[0] * 2 - nm[0] * hl * .7},${tip[1] - tg[1] * 2 - nm[1] * hl * .7} Z`;
    return [S('circle', { class: 'sym-bg', r: r + 1 }),
      S('path', { class: 'sym-ring', 'stroke-width': R ? 4.2 : 2.2, d: `M${p0[0]},${p0[1]} A${rr},${rr} 0 1 1 ${p1[0]},${p1[1]}` }),
      S('path', { class: 'sym-head', d: head }),
      S('text', { class: 'sym-l', y: R ? 0.5 : -2.5 }, type),
      R ? null : S('line', { class: 'sym-bar', x1: -5.5, x2: 5.5, y1: 6, y2: 6 })];
  }
  (cld.loops || []).forEach((l) => {
    const g = S('g', { class: `sym ${l.type === 'R' ? 'r' : 'b'}`, tabindex: '0', role: 'button', 'aria-label': `${l.type === 'R' ? '강화' : '균형'} 순환 ${l.name || l.id}: ${l.label}` },
      S('title', null, `${l.name || l.id} — ${l.label}`), S('g', { class: 'sym-in' }, ...symbolSvg(l.type)), S('text', { class: 'sym-name', y: 29 }, l.name || l.id));
    g.addEventListener('click', (ev) => { ev.stopPropagation(); pickLoop(l.id); });
    g.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pickLoop(l.id); } });
    g.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    gSym.append(g); sEl[l.id] = g;
  });
  function placeSymbols() {
    const taken = [];
    const cost = (x, y) => {
      let c = 0;
      nodes.forEach((n) => { const dx = Math.abs(x - n.x), dy = y - n.y; if (Math.hypot(x - n.x, dy) < n.r + 24) c += 3; if (Math.abs(dx) < n.hw + 20 && dy > n.r && dy < n.r + n.lh + 24) c += 2; });
      taken.forEach(([tx, ty]) => { if (Math.hypot(x - tx, y - ty) < 46) c += 2; });
      return c;
    };
    const order = [...(cld.loops || [])].sort((a, b) => (a.id === st.loop ? -1 : b.id === st.loop ? 1 : 0));
    order.forEach((l) => {
      const [cx, cy] = loopCenter(l); let best = [cx, cy], bc = Infinity;
      outer: for (let ring = 0; ring < 5; ring++) {
        const cnt = ring ? 10 + ring * 2 : 1;
        for (let k = 0; k < cnt; k++) {
          const a = (2 * Math.PI * k) / cnt, x = cx + Math.cos(a) * ring * 26, y = cy + Math.sin(a) * ring * 26, c = cost(x, y) + ring * 0.3;
          if (c < bc) { bc = c; best = [x, y]; } if (bc < 0.01) break outer;
        }
      }
      taken.push(best); const sel = st.loop === l.id;
      sEl[l.id].setAttribute('transform', `translate(${best[0]},${best[1]}) scale(${sel ? 1.5 : 1})`);
    });
  }
  const placeNodes = () => nodes.forEach((n) => nEl[n.id].setAttribute('transform', `translate(${n.x},${n.y})`));
  const placeAll = () => { placeNodes(); cld.edges.forEach(geom); placeSymbols(); };
  placeAll();

  /* 보기 영역(팬·줌) */
  const vb = { x: 0, y: 0, w: W, h: H };
  const applyVB = () => svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
  const zoomBy = (f, cx = vb.x + vb.w / 2, cy = vb.y + vb.h / 2) => {
    const nw = Math.max(W / 4, Math.min(W * 1.6, vb.w * f)), k = nw / vb.w;
    vb.x = cx - (cx - vb.x) * k; vb.y = cy - (cy - vb.y) * k; vb.w = nw; vb.h = vb.h * k; applyVB();
  };
  const toSvg = (ev) => { const r = svg.getBoundingClientRect(); return [vb.x + ((ev.clientX - r.left) / r.width) * vb.w, vb.y + ((ev.clientY - r.top) / r.height) * vb.h]; };
  svg.addEventListener('wheel', (ev) => { if (!(ev.ctrlKey || ev.metaKey)) return; ev.preventDefault(); const [x, y] = toSvg(ev); zoomBy(ev.deltaY > 0 ? 1.12 : 1 / 1.12, x, y); }, { passive: false });
  svg.addEventListener('pointerdown', (ev) => {
    if (ev.target.closest('.node') || ev.target.classList.contains('hit')) return;
    const start = [ev.clientX, ev.clientY, vb.x, vb.y]; svg.classList.add('panning'); svg.setPointerCapture(ev.pointerId);
    let moved = false;
    const mv = (e2) => { const r = svg.getBoundingClientRect(); const dx = e2.clientX - start[0], dy = e2.clientY - start[1]; if (Math.hypot(dx, dy) > 3) moved = true; vb.x = start[2] - (dx / r.width) * vb.w; vb.y = start[3] - (dy / r.height) * vb.h; applyVB(); };
    const up = () => { svg.classList.remove('panning'); svg.removeEventListener('pointermove', mv); svg.removeEventListener('pointerup', up); if (!moved) select(null); };
    svg.addEventListener('pointermove', mv); svg.addEventListener('pointerup', up);
  });
  /* 순환 선택: 그 순환을 원(2개면 좌우 타원)으로 재배치하고 나머지는 바깥으로 비킨다 */
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  function targets(loopId) {
    const out = {}; nodes.forEach((n) => { out[n.id] = [n.bx, n.by]; });
    if (!loopId) return out;
    const l = L[loopId], ord = orderOf(l), ns = ord.map((i) => N[i]);
    let cx = ns.reduce((t, n) => t + n.bx, 0) / ns.length, cy = ns.reduce((t, n) => t + n.by, 0) / ns.length;
    const two = ord.length <= 2, rx = two ? 150 : Math.max(125, 40 * ord.length), ry = two ? 0 : rx;
    cx = clamp(cx, rx + 90, W - rx - 90); cy = clamp(cy, ry + 90, H - ry - 90);
    ord.forEach((id, i) => { const a = two ? Math.PI * (1 - i) : -Math.PI / 2 + (2 * Math.PI * i) / ord.length; out[id] = [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
    const inL = new Set(ord), keep = rx + 85;
    nodes.forEach((n, k) => { if (inL.has(n.id)) return; let dx = n.bx - cx, dy = n.by - cy, d = Math.hypot(dx, dy);
      if (d < 1) { dx = Math.cos(k); dy = Math.sin(k); d = 1; } const eh = Math.hypot(dx / (rx + 85), dy / (ry + 75 || 75)); // 타원 판정
      if (eh < 1) { const f = 1 / eh; out[n.id] = [cx + dx * f * 1.04, cy + dy * f * 1.04]; } });
    const px = nodes.map((n) => ({ id: n.id, x: out[n.id][0], y: out[n.id][1], hw: n.hw, r: n.r, lh: n.lh })); // 변수가 많을 때 비킨 자리끼리 겹치면 다시 밀어낸다
    resolveOverlaps(px, 60, 10);
    px.forEach((q) => { out[q.id] = [q.x, q.y]; });
    return out;
  }
  function fitBox(pos) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    nodes.forEach((n) => { const [x, y] = pos[n.id]; x0 = Math.min(x0, x - n.hw); x1 = Math.max(x1, x + n.hw); y0 = Math.min(y0, y - n.r - 12); y1 = Math.max(y1, y + n.r + n.lh + 8); });
    let w = (x1 - x0) + 80, hh = (y1 - y0) + 80; const ar = W / H; if (w / hh < ar) w = hh * ar; else hh = w / ar;
    w = Math.max(w, W * 0.55); hh = w / ar; return { x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - hh / 2, w, h: hh };
  }
  let raf = 0;
  function applyLoopLayout(animate) {
    cancelAnimationFrame(raf);
    const to = targets(st.loop), from = Object.fromEntries(nodes.map((n) => [n.id, [n.x, n.y]])), vTo = st.loop ? fitBox(to) : { x: 0, y: 0, w: W, h: H }, vFrom = { ...vb };
    const set = (k) => { nodes.forEach((n) => { n.x = from[n.id][0] + (to[n.id][0] - from[n.id][0]) * k; n.y = from[n.id][1] + (to[n.id][1] - from[n.id][1]) * k; });
      ['x', 'y', 'w', 'h'].forEach((q) => { vb[q] = vFrom[q] + (vTo[q] - vFrom[q]) * k; }); applyVB(); placeAll(); };
    if (!animate || REDUCED) { set(1); return; }
    const t0 = performance.now(), dur = 420;
    const step = (t) => { const k = Math.min(1, (t - t0) / dur), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; set(e); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
  }
  function enableDrag(g, n) {
    g.addEventListener('pointerdown', (ev) => {
      ev.stopPropagation(); const start = [ev.clientX, ev.clientY]; let moved = false;
      g.setPointerCapture(ev.pointerId);
      const mv = (e2) => { if (!moved && Math.hypot(e2.clientX - start[0], e2.clientY - start[1]) < 5) return; moved = true; [n.x, n.y] = toSvg(e2); if (!st.loop) { n.bx = n.x; n.by = n.y; } placeAll(); };
      const up = () => { g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', up); if (!moved) select({ t: 'node', id: n.id }); else if (!st.loop) { ed.positions[n.id] = [Math.round(n.bx), Math.round(n.by)]; persist(); } };
      g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up);
    });
  }

  /* 측면 패널 */
  const panel = h('aside', { class: 'card panel', 'aria-label': '선택한 항목의 자세한 속성', 'aria-live': 'polite' });
  function edgeLine(e, from) { // 목록에서 쓰는 한 줄
    const o = from === e.src ? V[e.dst] : V[e.src];
    return h('button', { class: 'rowlink', type: 'button', style: 'width:100%;background:none;border:0;text-align:left', onclick: () => select({ t: 'edge', id: e.id }) },
      h('span', { class: 'rel' }, from === e.src ? '결과' : '원인'), o.name, polBadge(e.polarity), h('span', { class: 'ev' }, e.user ? '✎' : statusInfo(e.status).icon));
  }
  function renderPanel(target, preview) {
    clear(panel);
    if (st.add) { addPanel(); return; }
    const tag = (txt) => h('div', { class: 'ptag' }, preview ? `${txt} · 미리보기 (눌러서 고정)` : txt);
    if (!target) {
      panel.append(tag('읽는 법'), h('h2', null, '원이나 화살표를 가리켜 보세요'),
        h('ol', { class: 'how' },
          h('li', null, h('b', null, '크기'), ' — 원이 클수록 근거 신호가 많습니다(원 안의 숫자).'),
          h('li', null, h('b', null, '색'), ' — 화살표 색은 ', term('극성'), '입니다. 파랑 + 는 같은 방향, 주황 − 는 반대 방향. ‘색 기준’을 바꾸면 순환 소속으로 볼 수 있습니다.'),
          h('li', null, h('b', null, '선 모양'), ' — 실선은 에이전트 검증 통과, 점선은 초안·미검증, 점쇄선(!)은 검증 이견입니다.')),
        h('p', { class: 'muted small', style: 'margin-top:14px' }, term('시차', '시차'), '·', term('기전'), '·', term('구조 신뢰도'), ' 같은 속성은 이 패널에만 나옵니다.'),
        h('div', { class: 'sub' }, h('h3', null, '순환 바로 보기'), loopButtons()));
      return;
    }
    if (target.t === 'node') {
      const v = V[target.id], ins = cld.edges.filter((e) => e.dst === v.id && shown(e)), outs = cld.edges.filter((e) => e.src === v.id && shown(e)), inL = nodeLoops[v.id] || [];
      panel.append(tag('변수'), h('h2', null, v.name), h('p', { class: 'small', style: 'color:var(--ink-2)' }, v.definition),
        h('dl', null, h('dt', null, term('근거 신호')), h('dd', null, `${v.n_evidence}건`),
          h('dt', null, '관련 가설'), h('dd', null, (v.hyp_ids || []).length ? v.hyp_ids.map((id) => h('a', { class: 'chip', style: 'margin:0 4px 4px 0', href: `#/packet/${id}`, title: hyps[id]?.name }, id)) : '없음'),
          h('dt', null, '속한 순환'), h('dd', null, inL.length ? inL.map((l) => h('button', { class: `chip ${l.type === 'R' ? 'r' : 'b'}`, type: 'button', style: 'margin:0 4px 4px 0', onclick: () => pickLoop(l.id) }, loopLabel(l))) : '없음')),
        h('div', { class: 'sub' }, h('h3', null, `이 변수에 영향을 주는 연결 ${ins.length}`), ins.length ? ins.map((e) => edgeLine(e, e.dst)) : h('p', { class: 'muted small' }, '들어오는 연결이 없습니다.')),
        h('div', { class: 'sub' }, h('h3', null, `이 변수가 영향을 주는 연결 ${outs.length}`), outs.length ? outs.map((e) => edgeLine(e, e.src)) : h('p', { class: 'muted small' }, '나가는 연결이 없습니다.')),
        h('div', { class: 'sub' }, h('h3', null, `근거 신호 ${(v.evidence || []).length}건`), (v.evidence || []).length ? signalCards(v.evidence) : h('p', { class: 'muted small' }, '없음')),
        (v.hyp_ids || []).length ? h('div', { class: 'sub' }, h('h3', null, '이 변수가 근거인 가설의 퓨처스 휠'), v.hyp_ids.map((id) => h('a', { class: 'btn small', style: 'margin:0 6px 6px 0', href: `#/wheel/${id}`, title: hyps[id]?.name }, `${id} 휠 →`))) : '');
      return;
    }
    if (target.t === 'edge' && E[target.id]?.user) {
      const e = E[target.id], a = V[e.src], b = V[e.dst];
      panel.append(tag('연구자 추가 연결 ✎'), h('h2', null, `${a.name} → ${b.name}`),
        h('div', { class: 'edge-sample' }, polBadge(e.polarity), h('span', { class: 'small' }, e.polarity === '+' ? '원인이 늘면 결과도 늘어남' : '원인이 늘면 결과는 줄어듦')),
        h('div', { class: 'edge-card' }, '연구자가 발행 전에 직접 추가한 연결입니다. 에이전트 검증을 거치지 않았으니 후보 경로로만 읽어 주세요.'),
        h('dl', null, h('dt', null, term('극성')), h('dd', null, e.polarity === '+' ? '+ (같은 방향)' : '− (반대 방향)'), h('dt', null, term('시차')), h('dd', null, e.lag), h('dt', null, term('기전')), h('dd', null, e.mechanism || '–'), h('dt', null, '검증 상태'), h('dd', null, '검증 없음(연구자 추가)')),
        h('div', { class: 'sub', style: 'display:flex;gap:8px;flex-wrap:wrap' },
          h('button', { class: 'btn small', type: 'button', onclick: () => select({ t: 'node', id: a.id }) }, `원인: ${a.name}`), h('button', { class: 'btn small', type: 'button', onclick: () => select({ t: 'node', id: b.id }) }, `결과: ${b.name}`),
          EDIT ? h('button', { class: 'btn small', type: 'button', 'data-del': e.id, onclick: () => removeUserEdge(e.id) }, '이 화살표 삭제') : null));
      return;
    }
    if (target.t === 'edge') {
      const e = E[target.id], a = V[e.src], b = V[e.dst], s = statusInfo(e.status), ver = e.verifier, eL = edgeLoops[e.id] || [];
      panel.append(tag('연결(간선)'), h('h2', null, `${a.name} → ${b.name}`),
        h('div', { class: 'edge-sample' }, polBadge(e.polarity), h('span', { class: 'small' }, e.polarity === '+' ? '원인이 늘면 결과도 늘어남' : '원인이 늘면 결과는 줄어듦')),
        h('div', { class: 'edge-card' }, h('div', { class: 'edge-sample' }, lineSample(s.dash, s.key === 'draft' ? 'var(--ink-3)' : 'var(--ink)'), statusChip(e.status)),
          s.key === 'draft' ? h('div', { class: 'small muted', style: 'margin-top:6px' }, '에이전트가 만든 초안입니다. 아직 검증되지 않았으니 후보 경로로만 읽어 주세요.') : null),
        h('dl', null,
          h('dt', null, term('극성')), h('dd', null, e.polarity === '+' ? '+ (같은 방향)' : '− (반대 방향)'),
          h('dt', null, term('시차')), h('dd', null, e.lag),
          h('dt', null, term('기전')), h('dd', null, e.mechanism || '–'),
          h('dt', null, term('구조 신뢰도')), h('dd', null, e.structural_confidence || '–'),
          h('dt', null, term('주장 일치')), h('dd', null, e.claim_match == null ? '–' : String(e.claim_match)),
          h('dt', null, term('검증 상태')), h('dd', null, e.status, ver ? h('div', { class: 'muted' }, `${ver.model || '–'} · ${ver.verdict || '–'}`, ver.note ? h('div', null, ver.note) : null) : null),
          h('dt', null, term('반증')), h('dd', null, e.counter_evidence ? h('span', { style: 'color:var(--danger)' }, '⚠ ', e.counter_evidence) : '수집된 반증 없음'),
          h('dt', null, '속한 순환'), h('dd', null, eL.length ? eL.map((l) => h('button', { class: `chip ${l.type === 'R' ? 'r' : 'b'}`, type: 'button', style: 'margin:0 4px 4px 0', onclick: () => pickLoop(l.id) }, loopLabel(l))) : '없음')),
        h('div', { class: 'sub' }, h('h3', null, `근거 신호 ${(e.evidence || []).length}건`), (e.evidence || []).length ? signalCards(e.evidence) : h('p', { class: 'muted small' }, '없음')),
        (e.counter_signals || []).length ? h('div', { class: 'sub' }, h('h3', null, `반증 신호 ${e.counter_signals.length}건`), signalCards(e.counter_signals, { counter: true })) : '',
        isHid(e) ? h('div', { class: 'edge-card', style: 'margin-top:8px' }, '숨긴 연결입니다. 발행 화면에서는 보이지 않습니다.') : '',
        h('div', { class: 'sub', style: 'display:flex;gap:8px;flex-wrap:wrap' },
          h('button', { class: 'btn small', type: 'button', onclick: () => select({ t: 'node', id: a.id }) }, `원인: ${a.name}`), h('button', { class: 'btn small', type: 'button', onclick: () => select({ t: 'node', id: b.id }) }, `결과: ${b.name}`),
          EDIT ? h('button', { class: 'btn small', type: 'button', 'data-hide': e.id, onclick: () => toggleHide(e.id) }, isHid(e) ? '숨김 해제' : '이 연결 숨기기') : null));
      return;
    }
    if (target.t === 'loop') {
      const l = L[target.id], names = l.nodes.map((n) => V[n]?.name);
      panel.append(tag(l.type === 'R' ? '강화 순환 (R)' : '균형 순환 (B)'), h('h2', null, `${loopLabel(l)} · ${l.label}`),
        h('p', { class: 'small', style: 'color:var(--ink-2)' }, l.type === 'R' ? ['변화가 돌고 돌며 스스로 커지는 고리입니다. ', term('강화 순환(R)')] : ['변화가 돌고 돌며 원래 자리로 되돌려지는 고리입니다. ', term('균형 순환(B)')]),
        h('div', { class: 'sub' }, h('h3', null, '순환 경로'), h('div', { class: 'path' }, [...names, names[0]].map((n, i, a) => [h('b', { key: i }, n), i < a.length - 1 ? ' → ' : ''])),
          h('p', { class: 'small muted' }, `약한(미검증) 연결이 하나라도 끼어 있으면 이 순환 전체가 후보입니다.`),
          l.edges.some((id) => hid.has(id)) ? h('p', { class: 'small', style: 'color:var(--danger)', 'data-hidnote': '1' }, '일부 연결을 숨겨서, 지도에서는 이 순환이 끊겨 보일 수 있습니다.') : null),
        h('div', { class: 'sub' }, h('h3', null, `순환을 이루는 연결 ${l.edges.length}`), l.edges.map((id) => { const e = E[id]; return h('button', { class: 'rowlink', type: 'button', style: 'width:100%;background:none;border:0;text-align:left', onclick: () => select({ t: 'edge', id }) },
          `${V[e.src].name} → ${V[e.dst].name}`, polBadge(e.polarity), h('span', { class: 'ev' }, statusInfo(e.status).icon)); })));
    }
  }
  function loopButtons() {
    return h('div', { style: 'display:grid;gap:6px' }, (cld.loops || []).map((l) => h('button', { class: `chip ${l.type === 'R' ? 'r' : 'b'}`, type: 'button', style: 'justify-content:flex-start;padding:6px 12px', onclick: () => pickLoop(l.id) }, loopLabel(l), ' ', l.label)));
  }

  /* 상호작용 */
  const base = () => (st.sel && st.sel.t !== 'loop' ? st.sel : st.loop ? { t: 'loop', id: st.loop } : st.sel);
  function hover(t) { if (st.add) return; st.hov = t; renderPanel(t || base(), !!t && JSON.stringify(t) !== JSON.stringify(base())); }
  function select(t) {
    if (st.add) { if (t && t.t === 'node') { addPick(t.id); return; } if (t) return; cancelAdd(); return; }
    st.sel = t; if (!t || t.t !== 'loop') { /* 순환 하이라이트는 유지 */ }
    const path = t ? `#/cld/${t.t}/${t.id}` : '#/cld';
    history.replaceState(null, '', location.search + path + themeQ());
    renderPanel(base(), false); paint();
  }
  function pickLoop(id) { st.loop = st.loop === id ? null : id; st.sel = st.loop ? { t: 'loop', id } : null; if (st.loop) st.mode = 'loop'; history.replaceState(null, '', location.search + (st.loop ? `#/cld/loop/${id}` : '#/cld') + themeQ()); syncControls(); renderPanel(base(), false); paint(); applyLoopLayout(true); }

  /* ===== 발행 전 편집(?edit=1): 위치 저장, 화살표 추가·삭제, 내보내기 ===== */
  const editMsg = h('span', { class: 'small muted', 'aria-live': 'polite', 'data-editmsg': '1' });
  function persist() {
    try { localStorage.setItem(PSK(getTheme()), JSON.stringify(ed.positions)); } catch (e) { /* 저장 불가 */ }
    if (!EDIT) { editMsg.textContent = '위치를 저장했습니다(이 브라우저).'; return; }
    try { localStorage.setItem(LSK(getTheme()), JSON.stringify({ version: 1, theme: getTheme(), positions: ed.positions, edges: ed.edges, hidden: [...hid] })); editMsg.textContent = '저장됨(이 브라우저). 발행하려면 “내보내기”로 파일을 받아 web/overrides/ 에 넣으세요.'; }
    catch (e) { editMsg.textContent = '이 브라우저에 저장하지 못했습니다. “내보내기”로 파일을 받아 두세요.'; }
  }
  function exportJson() {
    const blob = new Blob([JSON.stringify({ version: 1, theme: getTheme(), positions: ed.positions, edges: ed.edges.map(({ id, src, dst, polarity, lag, mechanism }) => ({ id, src, dst, polarity, lag, mechanism })), hidden: [...hid] }, null, 1)], { type: 'application/json' });
    const a = h('a', { href: URL.createObjectURL(blob), download: `cld_${getTheme()}.json` }); document.body.append(a); a.click(); a.remove();
    editMsg.textContent = `cld_${getTheme()}.json 을 내려받았습니다. web/overrides/ 폴더에 넣으면 발행 화면에 반영됩니다.`;
  }
  function resetPositions() {
    ed.positions = {}; nodes.forEach((n) => { n.bx = autoPos[n.id][0]; n.by = autoPos[n.id][1]; });
    applyLoopLayout(true); persist(); editMsg.textContent = '자동 배치로 되돌렸습니다.';
  }
  function removeUserEdge(id) {
    const els = eEl[id]; if (!els) return;
    els.g.remove(); els.haloEl.remove(); delete eEl[id]; delete E[id];
    cld.edges.splice(cld.edges.findIndex((x) => x.id === id), 1); ed.edges = ed.edges.filter((x) => x.id !== id);
    persist(); st.sel = null; history.replaceState(null, '', location.search + '#/cld' + themeQ()); renderPanel(base(), false); paint();
  }
  function toggleHide(id) {
    if (hid.has(id)) hid.delete(id); else hid.add(id);
    ed.hidden = [...hid]; persist(); renderPanel(base(), false); paint();
  }
  function startAdd() { st.add = { from: null, to: null, note: '' }; st.sel = null; paintPick(); renderPanel(null); }
  function cancelAdd() { st.add = null; paintPick(); renderPanel(base(), false); }
  function paintPick() { Object.entries(nEl).forEach(([id, g]) => g.classList.toggle('pick', !!st.add && (st.add.from === id || st.add.to === id))); canvas.classList.toggle('adding', !!st.add); }
  function addPick(id) {
    const a = st.add;
    if (!a.from) { a.from = id; a.note = ''; }
    else if (!a.to) {
      if (id === a.from) { a.note = '원인과 결과는 서로 다른 변수여야 합니다. 다른 변수를 누르세요.'; }
      else { const dup = cld.edges.find((e) => e.src === a.from && e.dst === id); if (dup) { st.add = null; paintPick(); select({ t: 'edge', id: dup.id }); editMsg.textContent = '이미 있는 연결이라 그 연결을 열었습니다.'; return; } a.to = id; a.note = ''; }
    }
    paintPick(); renderPanel(null);
  }
  function addPanel() {
    const a = st.add, nm = (i) => V[i].name;
    const cancel = h('button', { class: 'btn small', type: 'button', 'data-cancel': '1', onclick: cancelAdd }, '취소');
    if (!a.from || !a.to) {
      panel.append(h('div', { class: 'ptag' }, '화살표 추가 · 편집 모드'), h('h2', null, a.from ? '결과 변수를 누르세요' : '원인 변수를 누르세요'),
        a.from ? h('p', { class: 'small' }, `원인: ${nm(a.from)}`) : h('p', { class: 'small muted' }, '원인이 되는 변수를 누른 뒤, 결과가 되는 변수를 누릅니다. 키보드는 변수에서 Enter입니다.'),
        a.note ? h('p', { class: 'small', style: 'color:var(--danger)', role: 'alert' }, a.note) : null, h('div', { class: 'sub' }, cancel));
      return;
    }
    let pol = '+';
    const lag = h('select', { id: 'u-lag', 'aria-label': '시차' }, LAGS.map((x) => h('option', { value: x, selected: x === '미정' ? '' : null }, x)));
    const mech = h('textarea', { id: 'u-mech', rows: '3', style: 'width:100%', placeholder: '왜 이어진다고 보는지 한두 문장(선택)', 'aria-label': '기전 메모' });
    const radio = (v, t) => h('label', { style: 'margin-right:14px' }, h('input', { type: 'radio', name: 'u-pol', value: v, checked: v === '+' ? '' : null, onchange: () => { pol = v; } }), ' ', t);
    const ok = h('button', { class: 'btn small primary', type: 'button', 'data-ok': '1', onclick: () => {
      const n = Math.max(0, ...ed.edges.map((x) => +String(x.id).replace(/\D/g, '') || 0)) + 1;
      const u = { id: `U${n}`, src: a.from, dst: a.to, polarity: pol, lag: lag.value, mechanism: mech.value.trim(), rel: 'causal', status: '연구자 추가, 미검증', evidence: [], user: true };
      ed.edges.push(u); cld.edges.push(u); E[u.id] = u; addEdgeEl(u); geom(u); st.add = null; paintPick(); persist(); select({ t: 'edge', id: u.id });
    } }, '추가');
    panel.append(h('div', { class: 'ptag' }, '화살표 추가 · 편집 모드'), h('h2', null, `${nm(a.from)} → ${nm(a.to)}`),
      h('div', { class: 'sub' }, h('h3', null, term('극성')), h('div', null, radio('+', '＋ 같은 방향'), radio('-', '− 반대 방향'))),
      h('div', { class: 'sub' }, h('h3', null, term('시차')), lag), h('div', { class: 'sub' }, h('h3', null, term('기전')), mech),
      h('p', { class: 'small muted' }, '추가한 화살표는 ✎ 표시가 붙고 “검증 없음”으로 보입니다.'), h('div', { class: 'sub', style: 'display:flex;gap:8px' }, ok, cancel));
  }
  const editBar = EDIT ? h('div', { class: 'card edit-bar', role: 'toolbar', 'aria-label': '발행 전 편집 도구' },
    h('b', null, '편집 모드(발행 전)'), h('span', { class: 'small muted' }, '원은 끌어서 옮기면 자동 저장됩니다.'),
    h('button', { class: 'btn small primary', type: 'button', 'data-act': 'add', onclick: startAdd }, '＋ 화살표 추가'),
    h('button', { class: 'btn small', type: 'button', 'data-act': 'reset-pos', onclick: resetPositions }, '자동 배치로 되돌리기'),
    h('button', { class: 'btn small', type: 'button', 'data-act': 'export', onclick: exportJson }, '내보내기(JSON)'),
    h('button', { class: 'btn small', type: 'button', 'data-act': 'discard', onclick: () => { try { localStorage.removeItem(LSK(getTheme())); } catch (e) {} location.reload(); } }, '저장 내용 버리고 발행 파일로'),
    editMsg) : null;

  /* 도구줄 */
  const search = h('input', { type: 'search', id: 'q', placeholder: '변수 이름·설명 검색', 'aria-label': '변수 검색', oninput: (ev) => { st.q = ev.target.value.trim(); paint(); }, onkeydown: (ev) => { if (ev.key === 'Enter') { const m = matches(); if (m.length) select({ t: 'node', id: m[0] }); } } });
  const count = h('span', { class: 'small muted', 'aria-live': 'polite' });
  const toggle = (set, key, label, cls = '') => h('button', { type: 'button', class: cls, 'aria-pressed': String(set.has(key)), onclick(ev) { set.has(key) ? set.delete(key) : set.add(key); ev.currentTarget.setAttribute('aria-pressed', String(set.has(key))); paint(); } }, label);
  const modeBtns = [['pol', '극성(+/−)'], ['loop', '순환(R/B)']].map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(st.mode === k), 'data-m': k, onclick() { st.mode = k; syncControls(); paint(); } }, t));
  const loopBtns = (cld.loops || []).map((l) => h('button', { type: 'button', class: l.type === 'R' ? 'r' : 'b', 'data-l': l.id, 'aria-pressed': 'false', title: l.label, onclick: () => pickLoop(l.id) }, loopLabel(l)));
  /* 순환 버튼: 12개 이하면 모두, 넘으면 짧은 순환 8개만 두고 나머지는 "더 보기" 목록(강화/균형 그룹)에 접는다 */
  function loopControl() {
    const ls = cld.loops || [], rank = [...ls].sort((a, b) => a.nodes.length - b.nodes.length || ls.indexOf(a) - ls.indexOf(b));
    const btnOf = Object.fromEntries(ls.map((l, i) => [l.id, loopBtns[i]]));
    if (ls.length <= 12) return h('div', { class: 'seg wrap', role: 'group', 'aria-label': '순환 강조' }, loopBtns);
    const shown = new Set(rank.slice(0, 8).map((l) => l.id)), rest = ls.filter((l) => !shown.has(l.id));
    const grp = (type, name) => { const xs = rest.filter((l) => l.type === type); return xs.length ? h('div', { class: 'lm-grp' }, h('span', { class: 'lm-name' }, `${name} ${xs.length}개`), h('div', { class: 'seg wrap', role: 'group', 'aria-label': `${name} 순환 더 보기` }, xs.map((l) => btnOf[l.id]))) : null; };
    return h('div', { class: 'loopctl' },
      h('div', { class: 'seg wrap', role: 'group', 'aria-label': '순환 강조(짧은 순환 8개)' }, ls.filter((l) => shown.has(l.id)).map((l) => btnOf[l.id])),
      h('details', { class: 'loop-more', open: rest.some((l) => l.id === st.loop) ? '' : null }, h('summary', null, `더 보기 · 순환 전체 목록 (${rest.length}개 더)`), h('div', { class: 'lm-body' }, grp('R', '강화'), grp('B', '균형'))));
  }
  function syncControls() { modeBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.m === st.mode))); loopBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.l === st.loop))); }
  const reset = h('button', { class: 'btn small', type: 'button', onclick() { st.q = ''; search.value = ''; st.pol = new Set(['+', '-']); st.stat = new Set(Object.keys(STATUS)); st.loop = null; st.sel = null; st.mode = 'pol'; history.replaceState(null, '', location.search + '#/cld' + themeQ()); applyLoopLayout(true); polBtns.forEach((b) => b.setAttribute('aria-pressed', 'true')); statBtns.forEach((b) => b.setAttribute('aria-pressed', 'true')); syncControls(); renderPanel(null); paint(); } }, '초기화');
  const polBtns = [toggle(st.pol, '+', '＋ 같은 방향'), toggle(st.pol, '-', '− 반대 방향')];
  const statBtns = [toggle(st.stat, '에이전트 검증 통과', '✓ 통과(실선)'), toggle(st.stat, '에이전트 초안, 미검증', '◌ 미검증(점선)'), toggle(st.stat, '에이전트 검증 이견', '! 이견(점쇄선)')];
  const tb = h('div', { class: 'cld-toolbar', role: 'toolbar', 'aria-label': '지도 도구' },
    h('div', { class: 'tb-group searchbox' }, h('label', { class: 'tl', for: 'q', style: 'margin:0;font-size:var(--fs-xs);color:var(--ink-3)' }, '변수 찾기'), search),
    h('div', { class: 'tb-group' }, h('span', { class: 'tl' }, '색 기준'), h('div', { class: 'seg', role: 'group', 'aria-label': '색 기준' }, modeBtns)),
    h('div', { class: 'tb-group' }, h('span', { class: 'tl' }, term('강화 순환(R)', '강화 순환(R)'), ' · ', term('균형 순환(B)', '균형 순환(B)'), ' 눌러서 강조'), loopControl()),
    h('div', { class: 'tb-group' }, h('span', { class: 'tl' }, term('극성') , ' 보기'), h('div', { class: 'seg soft', role: 'group', 'aria-label': '극성 필터' }, polBtns)),
    h('div', { class: 'tb-group' }, h('span', { class: 'tl' }, term('검증 상태'), ' 보기'), h('div', { class: 'seg soft', role: 'group', 'aria-label': '검증 상태 필터' }, statBtns)),
    h('div', { class: 'tb-group' }, h('span', { class: 'tl' }, ' '), h('div', { style: 'display:flex;gap:10px;align-items:center' }, reset, count)));

  /* 범례: 3개 채널만 */
  const dot = (r) => S('svg', { width: 2 * r + 2, height: 2 * r + 2, 'aria-hidden': 'true' }, S('circle', { cx: r + 1, cy: r + 1, r, fill: 'var(--surface)', stroke: 'var(--ink-2)', 'stroke-width': 1.6 }));
  const symLegend = (t) => { const g = S('g', { class: `sym ${t === 'R' ? 'r' : 'b'}`, transform: 'translate(17,17)' }, S('g', { class: 'sym-in' }, ...symbolSvg(t))); return S('svg', { width: 34, height: 34, 'aria-hidden': 'true' }, g); };
  const legend = h('div', { class: 'legend', role: 'group', 'aria-label': '범례' },
    h('span', { class: 'lg' }, h('span', { class: 'lt' }, '크기'), dot(8), dot(13), dot(18), '근거 신호 수'),
    h('span', { class: 'lg' }, h('span', { class: 'lt' }, '색'), h('span', { class: 'pol pos' }, '+'), h('span', { class: 'pol neg' }, '−'), '극성'),
    h('span', { class: 'lg' }, h('span', { class: 'lt' }, '순환'), symLegend('R'), '강화(두꺼운 고리)', symLegend('B'), '균형(막대 있는 고리)'),
    h('span', { class: 'lg' }, h('span', { class: 'lt' }, '선'), lineSample('', 'var(--ink)'), '검증 통과', lineSample('5 6', 'var(--ink-3)'), '초안·미검증', lineSample('', 'var(--ink)'), '검증 이견(!)', S('svg', { width: 26, height: 18, 'aria-hidden': 'true' }, S('path', { d: 'M2,9 L24,9', stroke: 'var(--ink-3)', 'stroke-width': 1.8 }), S('path', { class: 'lagmark', d: 'M10,3 L8,15 M15,3 L13,15', stroke: 'var(--ink-2)' })), '시차 있음(//)'),
    (EDIT || ed.edges.length) ? h('span', { class: 'lg' }, h('span', { class: 'lt' }, '추가'), lineSample('1 6', 'var(--user)'), '✎ 연구자가 추가(검증 없음)') : null);
  const canvas = h('div', { class: 'card canvas-card cld mode-pol' }, svg,
    h('div', { class: 'zoom' }, h('button', { type: 'button', 'aria-label': '확대', onclick: () => zoomBy(1 / 1.25) }, '+'), h('button', { type: 'button', 'aria-label': '축소', onclick: () => zoomBy(1.25) }, '−'),
      h('button', { type: 'button', 'aria-label': '처음 보기로', onclick: () => { const b = st.loop ? fitBox(targets(st.loop)) : { x: 0, y: 0, w: W, h: H }; Object.assign(vb, b); applyVB(); } }, '⌂')),
    EDIT ? null : h('button', { type: 'button', class: 'btn small snapbtn2', 'data-act': 'reset-pos', title: '옮긴 위치를 지우고 자동 배치로 돌립니다', onclick: resetPositions }, '배치 되돌리기'),
    h('button', { type: 'button', class: 'btn small snapbtn', 'data-act': 'snap', title: '지금 보는 지도를 그림 파일(PNG)로 저장합니다', onclick: async (ev) => {
      const b = ev.currentTarget; b.disabled = true; const t0 = b.textContent; b.textContent = '저장 중…';
      try {
        const nu = cld.edges.filter((e) => e.user).length;
        await savePng(svg, { title: `인과순환지도 · 주제 ${getTheme()}`, sub: `변수 ${cld.variables.length}개 · 연결 ${cld.edges.length - nu - nHid()}개${nu ? ` · 연구자 추가 ${nu}개` : ''} · ${today()}`, filename: `cld_${getTheme()}_${stamp()}.png`,
          legend: ['선: 실선 = 검증 통과, 파선 = 초안·미검증, 느낌표 = 검증 이견, // = 시차 있음', '색: 파랑 + = 같은 방향, 주황 − = 반대 방향 (순환 보기에서는 순환 종류 색)' + (nu ? ' · 황금 점선 ✎ = 연구자 추가(검증 없음)' : '')] });
        b.textContent = '저장됨 ✓';
      } catch (e) { b.textContent = '저장 실패'; console.warn(e); }
      setTimeout(() => { b.textContent = t0; b.disabled = false; }, 1800);
    } }, '사진 저장'),
    h('div', { class: 'canvas-hint' }, '끌어서 이동 · Ctrl+휠로 확대 · 원은 끌어서 옮길 수 있음 · R/B 기호를 누르면 순환이 원으로 펼쳐집니다'));
  const wrap = h('div', { class: 'cld-wrap' }, h('div', null, h('div', { class: 'card', style: 'overflow:hidden' }, canvas, legend)), panel);
  root.append(...(editBar ? [editBar] : []), tb, wrap);

  /* 칠하기: 필터·검색·순환 강조를 한 곳에서 */
  const matches = () => st.q ? cld.variables.filter((v) => (v.name + ' ' + (v.definition || '')).toLowerCase().includes(st.q.toLowerCase())).map((v) => v.id) : [];
  function paint() {
    canvas.classList.toggle('mode-pol', st.mode === 'pol'); canvas.classList.toggle('mode-loop', st.mode === 'loop');
    const m = new Set(matches()), L0 = st.loop ? L[st.loop] : null;
    let shownE = 0;
    cld.edges.forEach((e) => {
      const els = eEl[e.id], pass = st.pol.has(e.polarity) && (e.user || st.stat.has(e.status));
      const inLoop = L0 ? L0.edges.includes(e.id) : true;
      const q = st.q ? m.has(e.src) || m.has(e.dst) : true;
      const dim = !pass || !inLoop || !q;
      const hd = isHid(e), gone = hd && !EDIT;
      els.g.style.display = els.halo.style.display = gone ? 'none' : '';
      els.g.classList.toggle('hidn', hd); els.halo.classList.toggle('hidn', hd);
      els.g.classList.toggle('dim', dim); els.halo.classList.toggle('dim', dim);
      els.g.classList.toggle('sel', st.sel?.t === 'edge' && st.sel.id === e.id); els.halo.classList.toggle('sel', st.sel?.t === 'edge' && st.sel.id === e.id);
      els.halo.classList.toggle('hl', !!L0 && inLoop);
      if (!dim && !e.user && !hd) shownE++;
    });
    let shownN = 0;
    nodes.forEach((n) => {
      const g = nEl[n.id];
      const inLoop = L0 ? L0.nodes.includes(n.id) : true, q = st.q ? m.has(n.id) : true;
      g.classList.toggle('dim', !inLoop || !q); g.classList.toggle('match', !!st.q && m.has(n.id));
      g.classList.toggle('sel', st.sel?.t === 'node' && st.sel.id === n.id);
      if (inLoop && q) shownN++;
    });
    (cld.loops || []).forEach((l) => { sEl[l.id].classList.toggle('dim', !!L0 && L0.id !== l.id); sEl[l.id].classList.toggle('sel', !!L0 && L0.id === l.id); });
    placeSymbols();
    const nu = cld.edges.filter((e) => e.user).length;
    const nh = nHid();
    count.textContent = `노드 ${shownN}/${nodes.length} · 연결 ${shownE}/${cld.edges.length - nu - nh} 표시${nu ? ` · 연구자 추가 ${nu}` : ''}${nh ? ` · 숨김 ${nh}` : ''}`;
  }
  syncControls(); paint(); renderPanel(base(), false);
  if (st.loop) applyLoopLayout(false);
  return root;
}
