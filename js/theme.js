// 주제 선택 상태: URL 해시 쿼리(?theme=T01) > localStorage > T03(기본)
const KEY = 'kg-theme-id-T08', DEF = 'T08';
let cur = null;
export function parseHash(hash = location.hash) {
  const raw = hash.replace(/^#\/?/, ''), i = raw.indexOf('?');
  const path = i < 0 ? raw : raw.slice(0, i), q = new URLSearchParams(i < 0 ? '' : raw.slice(i + 1));
  return { parts: path.split('/').filter(Boolean).map(decodeURIComponent), theme: q.get('theme') };
}
export function getTheme() {
  if (cur) return cur;
  let t = parseHash().theme; if (!t) { try { t = localStorage.getItem(KEY); } catch (e) {} }
  cur = /^T\d{2}$/.test(t || '') ? t : DEF; return cur;
}
export function setTheme(id) { cur = id; try { localStorage.setItem(KEY, id); } catch (e) {} }
export const themeQ = () => `?theme=${getTheme()}`;
export const withTheme = (path) => path + themeQ();            // '#/cld/loop/R1' → '#/cld/loop/R1?theme=T01'
export const isDefault = () => getTheme() === DEF;
