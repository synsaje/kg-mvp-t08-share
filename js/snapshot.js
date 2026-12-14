// 사진 저장: 화면의 SVG를 밝은 배경 PNG로 내려받는다(브라우저 안에서만 처리).
// 전체 지도를 담고(확대·이동 상태와 무관), 머리말(제목·날짜)과 꼬리말(고정 안내·범례)을 붙인다.
import { NOTICE } from './api.js';

const PROPS = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin',
  'opacity', 'font-family', 'font-size', 'font-weight', 'font-style', 'text-anchor', 'dominant-baseline', 'paint-order', 'letter-spacing', 'display', 'visibility'];
const SCALE = 2;

function inlineStyles(src, dst) {
  const a = [src, ...src.querySelectorAll('*')], b = [dst, ...dst.querySelectorAll('*')];
  a.forEach((el, i) => {
    const cs = getComputedStyle(el), t = b[i];
    if (!t || !t.style) return;
    PROPS.forEach((p) => { const v = cs.getPropertyValue(p); if (v) t.style.setProperty(p, v); });
    t.removeAttribute('class');
  });
}

function wrapLines(ctx, text, maxW) {
  const out = []; let line = '';
  for (const word of text.split(' ')) {
    const t = line ? line + ' ' + word : word;
    if (ctx.measureText(t).width > maxW && line) { out.push(line); line = word; } else line = t;
  }
  if (line) out.push(line);
  return out;
}

export async function savePng(svg, { title, sub, filename, legend = [] }) {
  const root = document.documentElement, prev = root.getAttribute('data-theme');
  if (prev === 'dark') root.setAttribute('data-theme', 'light');
  let clone, box, bg, font;
  try {
    // 화면 전체를 덮는 배경 사각형(끌어서 이동용)은 범위 계산에서 뺀다
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    [...svg.children].forEach((c) => {
      if (c.tagName === 'defs' || c.tagName === 'style') return;
      let q; try { q = c.getBBox(); } catch (e) { return; }
      if (!q.width || !q.height || q.width > 3000 || q.height > 3000) return;
      x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x + q.width); y1 = Math.max(y1, q.y + q.height);
    });
    box = { x: x0 - 24, y: y0 - 24, w: x1 - x0 + 48, h: y1 - y0 + 48 };
    bg = getComputedStyle(document.body).backgroundColor;
    font = getComputedStyle(document.body).fontFamily;
    clone = svg.cloneNode(true);
    inlineStyles(svg, clone);
  } finally { if (prev === 'dark') root.setAttribute('data-theme', 'dark'); }
  if (!(box.w > 60 && box.h > 60)) throw new Error('저장할 그림이 비어 있습니다');
  ['role', 'aria-label', 'class', 'style', 'width', 'height'].forEach((k) => clone.removeAttribute(k));
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('viewBox', `${box.x} ${box.y} ${box.w} ${box.h}`);
  clone.setAttribute('width', box.w); clone.setAttribute('height', box.h);
  clone.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  [...clone.children].forEach((c) => { if (c.tagName === 'rect' && +c.getAttribute('width') > 3000) c.remove(); });
  const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  ['x', 'y'].forEach((k) => r.setAttribute(k, box[k])); r.setAttribute('width', box.w); r.setAttribute('height', box.h); r.setAttribute('fill', bg);
  clone.insertBefore(r, clone.firstChild);

  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml;charset=utf-8' }));
  const img = new Image();
  await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('그림을 만들지 못했습니다')); img.src = url; });

  const LW = Math.max(box.w, 900), M = 36, tw = LW - M * 2;
  const mc = document.createElement('canvas').getContext('2d');
  mc.font = `13px ${font}`;
  const foot = [NOTICE, ...legend].flatMap((t, i) => wrapLines(mc, t, tw).map((l, j) => ({ t: l, b: i === 0 && j === 0 })));
  const headH = 64, footH = 20 + foot.length * 21 + 16;
  const cv = document.createElement('canvas');
  cv.width = Math.round(LW * SCALE); cv.height = Math.round((headH + box.h + footH) * SCALE);
  const c = cv.getContext('2d'); c.scale(SCALE, SCALE);
  c.fillStyle = bg; c.fillRect(0, 0, LW, headH + box.h + footH);
  c.fillStyle = '#1b1f27'; c.textBaseline = 'alphabetic';
  c.font = `700 20px ${font}`; c.fillText(title, M, 34);
  c.font = `13px ${font}`; c.fillStyle = '#5b6270'; c.fillText(sub, M, 54);
  c.drawImage(img, (LW - box.w) / 2, headH, box.w, box.h);
  c.strokeStyle = '#c9ccd3'; c.lineWidth = 1; c.beginPath(); c.moveTo(M, headH + box.h + 8); c.lineTo(LW - M, headH + box.h + 8); c.stroke();
  foot.forEach((f, i) => { c.font = `${f.b ? '700 ' : ''}13px ${font}`; c.fillStyle = f.b ? '#1b1f27' : '#3d4350'; c.fillText(f.t, M, headH + box.h + 30 + i * 21); });
  URL.revokeObjectURL(url);

  const blob = await new Promise((ok) => cv.toBlob(ok, 'image/png'));
  if (!blob) throw new Error('PNG로 바꾸지 못했습니다');
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export const stamp = () => { const d = new Date(); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; };
export const today = () => { const d = new Date(); return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`; };
