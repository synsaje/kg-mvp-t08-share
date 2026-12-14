// 직접 구현한 자동 배치(Fruchterman–Reingold 변형 + 사각형 겹침 해소). 같은 입력이면 항상 같은 결과.
function rng(seed) { let a = seed; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function forceLayout(nodes, edges, { W = 1000, H = 640, pad = 70, seed = 11 } = {}) {
  const N = nodes.length, rnd = rng(seed), idx = Object.fromEntries(nodes.map((n, i) => [n.id, i]));
  nodes.forEach((n, i) => { const a = (2 * Math.PI * i) / N; n.x = W / 2 + Math.cos(a) * W * 0.32 + (rnd() - .5) * 20; n.y = H / 2 + Math.sin(a) * H * 0.32 + (rnd() - .5) * 20; });
  const K = Math.sqrt((W * H) / N) * 0.95, iters = 420;
  for (let it = 0; it < iters; it++) {
    const temp = (1 - it / iters) * 38 + 1.5, dx = new Array(N).fill(0), dy = new Array(N).fill(0);
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      let ex = nodes[i].x - nodes[j].x, ey = nodes[i].y - nodes[j].y, d = Math.hypot(ex, ey) || 0.01;
      const f = (K * K) / d / d; dx[i] += ex * f; dy[i] += ey * f; dx[j] -= ex * f; dy[j] -= ey * f;
    }
    for (const e of edges) {
      const i = idx[e.src], j = idx[e.dst]; if (i == null || j == null) continue;
      const ex = nodes[i].x - nodes[j].x, ey = nodes[i].y - nodes[j].y, d = Math.hypot(ex, ey) || 0.01;
      const f = (d / K) * 0.55; dx[i] -= ex * f; dy[i] -= ey * f; dx[j] += ex * f; dy[j] += ey * f;
    }
    for (let i = 0; i < N; i++) {
      dx[i] += (W / 2 - nodes[i].x) * 0.012; dy[i] += (H / 2 - nodes[i].y) * 0.016;
      const d = Math.hypot(dx[i], dy[i]) || 0.01, s = Math.min(d, temp) / d;
      nodes[i].x += dx[i] * s; nodes[i].y += dy[i] * s;
    }
  }
  // 경계에 맞춰 늘리기
  const ext = (n) => ({ l: n.x - n.hw, r: n.x + n.hw, t: n.y - n.r, b: n.y + n.r + n.lh });
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  nodes.forEach((n) => { const e = ext(n); minX = Math.min(minX, e.l); maxX = Math.max(maxX, e.r); minY = Math.min(minY, e.t); maxY = Math.max(maxY, e.b); });
  const sx = (W - 2 * pad) / (maxX - minX), sy = (H - 2 * pad) / (maxY - minY);
  nodes.forEach((n) => { n.x = pad + (n.x - minX) * sx; n.y = pad + (n.y - minY) * sy; });
  resolveOverlaps(nodes, 60, 14, { W, H, pad });
  return nodes;
}
export function resolveOverlaps(nodes, passes = 30, gap = 12, bounds) {
  for (let p = 0; p < passes; p++) {
    let moved = false;
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i], b = nodes[j];
      const ox = Math.min(a.x + a.hw, b.x + b.hw) - Math.max(a.x - a.hw, b.x - b.hw) + gap;
      const oy = Math.min(a.y + a.r + a.lh, b.y + b.r + b.lh) - Math.max(a.y - a.r, b.y - b.r) + gap;
      if (ox > 0 && oy > 0) {
        moved = true;
        if (ox < oy) { const s = (a.x < b.x ? -1 : 1) * ox / 2; a.x += s; b.x -= s; }
        else { const s = (a.y < b.y ? -1 : 1) * oy / 2; a.y += s; b.y -= s; }
      }
    }
    if (bounds) nodes.forEach((n) => { n.x = Math.max(bounds.pad * 0.5 + n.hw, Math.min(bounds.W - bounds.pad * 0.5 - n.hw, n.x)); n.y = Math.max(bounds.pad * 0.5 + n.r, Math.min(bounds.H - bounds.pad * 0.5 - n.r - n.lh, n.y)); });
    if (!moved) break;
  }
}
export function wrapLabel(text, max = 9) {
  if (!/[\u3131-\u318E\uAC00-\uD7A3]/.test(text)) max = Math.round(max * 1.9); // 영문은 글자 폭이 좁아 한 줄에 더 담고, 낱말 가운데서 끊지 않는다
  const words = text.split(/\s+/), lines = []; let cur = '';
  const push = () => { if (cur) lines.push(cur); cur = ''; };
  for (let w of words) {
    while (w.length > max) { // 긴 낱말은 가운뎃점·붙임표 뒤에서 먼저 자른다
      let cut = Math.max(w.slice(0, max).lastIndexOf('·'), w.slice(0, max).lastIndexOf('-'));
      cut = cut > 2 ? cut + 1 : max; if (cur) push(); lines.push(w.slice(0, cut)); w = w.slice(cut);
    }
    if (!cur) cur = w; else if ((cur + ' ' + w).length <= max + 1) cur += ' ' + w; else { push(); cur = w; }
  }
  push(); return lines;
}
