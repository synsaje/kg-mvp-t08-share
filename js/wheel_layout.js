// 퓨처스 휠 결정적 배치: 부채꼴 + 동심원(원 위에 사건을 놓는다) + 곡선 연결선
import { wrapLabel } from './layout.js';

export const NW = 150, LH = 17, CHARS = 9;
const FAN = 42 * Math.PI / 180;     // 원인·결과 부채꼴 반각
const AFAN = 34 * Math.PI / 180;    // 연관(위·아래) 부채꼴 반각
const STEP = NW + 34;               // 고리 사이 간격

export function layoutWheel(d, opts = {}) {
  const circle = !!opts.circle;
  const ev = d.events;
  const C = { id: d.center.id, x: 0, y: 0, hw: 150, center: true };
  C.lines = wrapLabel(d.center.name, circle ? 9 : 13); C.hh = Math.max(64, C.lines.length * 12 + 42);
  if (circle) { const w = Math.max(...C.lines.map((t) => t.length)) * 19, hh = C.lines.length * 24 + 26; C.hw = C.hh = Math.max(74, Math.ceil(Math.hypot(w / 2, hh / 2)) + 8); C.circle = true; }
  const ids = Object.fromEntries(ev.map((e) => [e.id, e])); ids[C.id] = C;
  ev.forEach((e) => {
    if (circle) {
      e.lines = wrapLabel(e.label, 8); e.circle = true;
      const w = Math.max(...e.lines.map((t) => t.length), 6) * 15, hh = (e.lines.length + 2) * 18;
      e.hw = e.hh = Math.ceil(Math.hypot(w / 2, hh / 2)) + 7;
    } else { e.lines = wrapLabel(e.label, CHARS); e.hw = NW / 2; e.hh = (22 + e.lines.length * LH + 24) / 2; }
    e.rg = Math.min(Math.max(e.ring || 1, 1), 3);
    e.sd = e.side === 'cause' || e.side === 'effect' ? e.side : 'assoc';
  });
  const nb = {}; ev.forEach((e) => (nb[e.id] = [])); nb[C.id] = [];
  d.links.forEach((l) => { nb[l.src]?.push(l.dst); nb[l.dst]?.push(l.src); });

  // 연관 사건은 위·아래로 번갈아(같은 고리 안에서) 나눈다
  const assoc = ev.filter((e) => e.sd === 'assoc').sort((a, b) => a.rg - b.rg || (a.id < b.id ? -1 : 1));
  const half = new Map(); let nTop = 0, nBot = 0;
  assoc.forEach((e) => { // 서로 이어진 연관 사건은 같은 쪽(위/아래)에 모아 선이 가운데를 가로지르지 않게 한다
    const mate = nb[e.id].map((id) => half.get(ids[id])).find(Boolean);
    let s = mate;
    if (!s || (s === 'top' ? nTop - nBot : nBot - nTop) >= 2) s = nTop <= nBot ? 'top' : 'bot';
    half.set(e, s); if (s === 'top') nTop++; else nBot++; e.sd = s;
  });

  const groups = []; // {sd, rg, items}
  ['cause', 'effect', 'top', 'bot'].forEach((sd) => [1, 2, 3].forEach((rg) => {
    const items = ev.filter((e) => e.sd === sd && e.rg === rg).sort((a, b) => (a.id < b.id ? -1 : 1));
    if (items.length) groups.push({ sd, rg, items });
  }));
  const vertical = (sd) => sd === 'cause' || sd === 'effect';

  // 고리(타원): 가로 반지름 RX는 원인·결과 열 간격, 세로 반지름 RY는 위·아래 연관 호의 높이.
  // 사건이 부채꼴 안에 다 들어갈 만큼만 키운다(결정적).
  const maxRg = Math.max(1, ...ev.map((e) => e.rg));
  const NWc = circle ? Math.max(...ev.map((e) => e.hw * 2), 100) : NW, step = circle ? Math.round(NWc * 0.84) : NWc + 34;
  const RX = [0], RY = [0];
  for (let r = 1; r <= maxRg; r++) {
    let rx = r === 1 ? C.hw + NWc / 2 + (circle ? 36 : 60) : RX[r - 1] + step;
    let ry = r === 1 ? C.hh + 40 + 50 : RY[r - 1] + 100;
    groups.filter((g) => g.rg === r).forEach((g) => {
      const v = vertical(g.sd), gap = v ? 16 : 18;
      const span = g.items.reduce((s, e) => s + (v ? e.hh * 2 : e.hw * 2) + gap, -gap);
      if (v) ry = Math.max(ry, span / (2 * Math.sin(FAN)) + 8); else rx = Math.max(rx, span / (2 * Math.sin(AFAN)) + 8);
    });
    RX[r] = rx; RY[r] = ry;
  }
  const lim = (g) => (vertical(g.sd) ? RY[g.rg] * Math.sin(FAN) : RX[g.rg] * Math.sin(AFAN));
  const put = (g, e, v) => { // v: 세로(원인·결과) 또는 가로(위·아래) 좌표 → 타원 위의 점
    const rx = RX[g.rg], ry = RY[g.rg], vt = vertical(g.sd), m = vt ? ry : rx;
    const t = Math.max(-m * 0.98, Math.min(m * 0.98, v)), o = Math.sqrt(1 - (t / m) ** 2);
    e.pv = t;
    const ck = (g.sd === 'cause' || g.sd === 'effect') && Math.abs(t) < C.hh + e.hh + 8;
    if (g.sd === 'effect') { e.x = Math.max(rx * o, ck ? C.hw + e.hw + 10 : 0); e.y = t; } else if (g.sd === 'cause') { e.x = -Math.max(rx * o, ck ? C.hw + e.hw + 10 : 0); e.y = t; } else if (g.sd === 'top') { e.x = t; e.y = -ry * o; } else { e.x = t; e.y = ry * o; }
    if (circle) { // 중심 원과 닿지 않도록 바깥으로 민다
      const need = C.hw + e.hw + 12;
      if (Math.hypot(e.x, e.y) < need) { if (vt) e.x = Math.sign(e.x || (g.sd === 'effect' ? 1 : -1)) * Math.sqrt(Math.max(0, need * need - e.y * e.y)); else e.y = Math.sign(e.y || (g.sd === 'bot' ? 1 : -1)) * Math.sqrt(Math.max(0, need * need - e.x * e.x)); }
    }
  };
  const coord = (e, g) => (vertical(g.sd) ? e.y : e.x);
  const pack = (g, want) => {
    const sz = (e) => (vertical(g.sd) ? e.hh : e.hw), gap = vertical(g.sd) ? 16 : 18, L = lim(g);
    const arr = g.items.map((e) => [e, want.get(e)]).sort((a, b) => a[1] - b[1] || (a[0].id < b[0].id ? -1 : 1));
    const pos = arr.map(([, w]) => Math.max(-L, Math.min(L, w)));
    for (let it = 0; it < 30; it++) {
      for (let i = 1; i < arr.length; i++) { const m = sz(arr[i - 1][0]) + sz(arr[i][0]) + gap; if (pos[i] - pos[i - 1] < m) { const s = (m - (pos[i] - pos[i - 1])) / 2; pos[i - 1] -= s; pos[i] += s; } }
      for (let i = 0; i < arr.length; i++) pos[i] = Math.max(-L, Math.min(L, pos[i]));
    }
    g.items = arr.map(([e], i) => { put(g, e, pos[i]); return e; });
  };
  // 첫 배치: 균등
  groups.forEach((g) => { const w = new Map(); const n = g.items.length, L = lim(g) * 0.85; g.items.forEach((e, i) => w.set(e, n === 1 ? 0 : -L + (2 * L * i) / (n - 1))); pack(g, w); });
  // 교차를 줄이려 이웃 위치의 평균으로 반복 정렬(안쪽→바깥쪽, 바깥쪽→안쪽)
  const place = (g) => {
    const w = new Map();
    g.items.forEach((e) => {
      const vs = nb[e.id].map((id) => ids[id]).filter((o) => o && o !== e && (o.center || o.sd === e.sd || (vertical(g.sd) && (o.sd === 'top' || o.sd === 'bot')) || (!vertical(g.sd) && o.sd !== e.sd)))
        .map((o) => (o.center ? 0 : vertical(g.sd) ? o.y : o.x));
      // 이웃이 반대편(원인↔결과)에 있으면 좌표가 뜻이 없으므로 제외했다
      w.set(e, vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : coord(e, g));
    });
    pack(g, w);
  };
  for (let s = 0; s < 4; s++) { groups.forEach(place); groups.slice().reverse().forEach(place); }

  // 마지막 겹침 정리(다른 모둠 사이): 접선 방향으로만 민다
  const all = ev;
  for (let it = 0; it < 120; it++) {
    let moved = false;
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      let ox = a.hw + b.hw + 12 - Math.abs(a.x - b.x), oy = a.hh + b.hh + 10 - Math.abs(a.y - b.y);
      if (circle) { const need = a.hw + b.hw + 10 - Math.hypot(a.x - b.x, a.y - b.y); ox = oy = need * 1.2; }
      if (ox > 0 && oy > 0) {
        moved = true;
        [[a, b, 1], [b, a, -1]].forEach(([p, q, s]) => {
          const g = groups.find((gg) => gg.items.includes(p)); const v = vertical(g.sd);
          const dv = v ? Math.sign(p.y - q.y) || s : Math.sign(p.x - q.x) || s;
          put(g, p, p.pv + dv * (v ? oy : ox) / 2 * 0.6);
        });
      }
    }
    if (!moved) break;
  }
  return { C, ev, ids, RX, RY, maxRg };
}

/* ── 연결선: 상자 경계에서 끊은 완만한 호. 다른 상자를 덜 가로지르는 굽힘을 고른다 ── */
const inBox = (n, x, y, pad = 0) => (n.circle ? Math.hypot(x - n.x, y - n.y) < n.hw + pad : n.center
  ? ((x - n.x) / (n.hw + pad)) ** 2 + ((y - n.y) / (n.hh + pad)) ** 2 < 1
  : Math.abs(x - n.x) < n.hw + pad && Math.abs(y - n.y) < n.hh + pad);
const bez = (p0, q, p2, t) => [(1 - t) * (1 - t) * p0[0] + 2 * (1 - t) * t * q[0] + t * t * p2[0], (1 - t) * (1 - t) * p0[1] + 2 * (1 - t) * t * q[1] + t * t * p2[1]];

export function routeLink(a, b, nodes, pad = 4) {
  const p0 = [a.x, a.y], p2 = [b.x, b.y], dx = p2[0] - p0[0], dy = p2[1] - p0[1], len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const others = nodes.filter((n) => n !== a && n !== b);
  let best = null;
  [0, 0.1, -0.1, 0.2, -0.2, 0.32, -0.32, 0.45, -0.45].forEach((k, ci) => {
    const q = [(p0[0] + p2[0]) / 2 + nx * len * k, (p0[1] + p2[1]) / 2 + ny * len * k];
    let hit = 0;
    for (let i = 4; i <= 96; i++) { const [x, y] = bez(p0, q, p2, i / 100); if (others.some((n) => inBox(n, x, y, 3))) hit++; }
    const score = hit * 100 + Math.abs(k) * 40 + ci * 0.01;
    if (!best || score < best.score) best = { score, q, k, hit };
  });
  const q = best.q;
  let t0 = 0, t1 = 1;
  for (let i = 0; i <= 200; i++) { const [x, y] = bez(p0, q, p2, i / 200); if (!inBox(a, x, y, pad)) { t0 = i / 200; break; } }
  for (let i = 200; i >= 0; i--) { const [x, y] = bez(p0, q, p2, i / 200); if (!inBox(b, x, y, pad)) { t1 = i / 200; break; } }
  const d1 = (t) => [2 * ((1 - t) * (q[0] - p0[0]) + t * (p2[0] - q[0])), 2 * ((1 - t) * (q[1] - p0[1]) + t * (p2[1] - q[1]))];
  const s = bez(p0, q, p2, t0), e = bez(p0, q, p2, t1), ds = d1(t0);
  const qc = [s[0] + (t1 - t0) / 2 * ds[0], s[1] + (t1 - t0) / 2 * ds[1]];
  return { s, e, q: qc, hit: best.hit };
}
