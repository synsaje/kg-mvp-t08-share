// 데이터 접근: ?mock=1 이면 web/mock/*.json, 아니면 /api/... (API_CONTRACT.md)
import { getTheme } from './theme.js';
import { withLang } from './i18n_data.js';
export const MOCK = new URLSearchParams(location.search).get('mock') === '1';
export const NOTICE = '검토용 초안, 미검증 · 후보 경로, 에이전트 검증, 투자 판단·예측 아님';
const cache = new Map();
const LS = 'kg-mock-events';

async function getJSON(url) {
  let res;
  try { res = await fetch(url, { headers: { Accept: 'application/json' } }); }
  catch (e) { throw new Error('서버에 연결하지 못했습니다.'); }
  if (!res.ok) throw new Error(`요청이 실패했습니다 (${res.status}).`);
  try { return await res.json(); } catch (e) { throw new Error('응답을 해석하지 못했습니다.'); }
}
function url(path) {
  const en = /[?&]lang=en/.test(path); path = path.split('?')[0]; let r; const D = en ? 'data/en_' : 'data/';
  if (/^\/api\/map$/.test(path)) return 'data/map.json';
  if (/^\/api\/megatrends$/.test(path)) return `${D}megatrends.json`;
  if ((r = path.match(/^\/api\/(themes|overview|cld|gaps)$/))) return `${D}${r[1]}.json`;
  if ((r = path.match(/^\/api\/hypotheses\/([^/]+)\/packet$/))) return `${D}packet_${r[1]}.json`;
  if ((r = path.match(/^\/api\/wheel\/([^/]+)$/))) return `${D}wheel_${r[1]}.json`;
  if ((r = path.match(/^\/api\/signals\/([^/]+)$/))) return `${D}signal_${r[1]}.json`;
  throw new Error('이 공개본에 없는 화면입니다.');
}
function url_unused(path) {
  if (!MOCK) return path;
  path = path.split('?')[0]; // 목 데이터는 주제 하나(T03)만 있다
  const m = path.match(/^\/api\/(overview|cld|gaps|map)$/) || [];
  if (m[1]) return `mock/${m[1]}.json`;
  let r;
  if ((r = path.match(/^\/api\/map\/domain\/([^/]+)$/))) return `mock/map_domain_${r[1]}.json`;
  if ((r = path.match(/^\/api\/hypotheses\/([^/]+)\/packet$/))) return `mock/packet_${r[1]}.json`;
  if ((r = path.match(/^\/api\/wheel\/([^/]+)$/))) return `mock/wheel_${r[1]}.json`;
  if ((r = path.match(/^\/api\/signals\/([^/]+)$/))) return `mock/signal_${r[1]}.json`;
  throw new Error('알 수 없는 경로: ' + path);
}
async function cached(path) {
  path = withLang(path);
  if (!cache.has(path)) cache.set(path, getJSON(url(path)).catch((e) => { cache.delete(path); throw e; }));
  return cache.get(path);
}
const localEvents = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { return {}; } };
const SIDE_OF = { out: 'effect', in: 'cause' };

export const api = {
  themes: () => (MOCK ? Promise.resolve({ themes: [{ id: 'T03', ord: 3, name: 'AI 인프라·반도체·전력', n_hyp: 8, n_signal: 150, n_variables: 16, n_edges: 25, n_loops: 12, n_events: 81, ready: true }] }) : cached('/api/themes')),
  overview: () => cached(`/api/overview?theme=${getTheme()}`),
  cld: () => cached(`/api/cld?theme=${getTheme()}`),
  gaps: () => cached(`/api/gaps?theme=${getTheme()}`),
  map: () => cached('/api/map'),
  mapDomain: (did) => cached(`/api/map/domain/${encodeURIComponent(did)}`),
  packet: (hid) => cached(`/api/hypotheses/${encodeURIComponent(hid)}/packet`),
  megatrends: () => cached('/api/megatrends'),
  signal: (sid) => cached(`/api/signals/${encodeURIComponent(sid)}`),
  async wheel(hid) {
    const d = await getJSON(url(withLang(`/api/wheel/${encodeURIComponent(hid)}`)));
    if (MOCK) { // 목 모드: 브라우저에 저장된 사람 사건을 합친다
      const ex = localEvents()[hid] || { events: [], links: [] };
      return { ...d, events: [...d.events, ...ex.events], links: [...d.links, ...ex.links] };
    }
    return d;
  },
  // direction: 'out' = 부모 → 새 사건(결과로), 'in' = 새 사건 → 부모(원인으로)
  async addEvent(hid, parent_id, text, direction) {
    if (MOCK) {
      const all = localEvents(), cur = await this.wheel(hid);
      const parent = cur.events.find((e) => e.id === parent_id);
      const id = hid + '-h' + Date.now().toString(36);
      const ev = { id, label: text, kind: 'human', date: null, signal_ids: [], status: '사람 추가', note: '', ring: Math.min((parent ? parent.ring : 0) + 1, 4), side: parent && parent.side !== 'center' && parent.side !== 'assoc' ? parent.side : SIDE_OF[direction] };
      const p = parent_id || hid;
      const ln = { id: 'L-' + id, src: direction === 'in' ? id : p, dst: direction === 'in' ? p : id, rel: 'causal', mechanism: '사람이 직접 추가한 연결입니다.', status: '사람 추가' };
      const cur2 = all[hid] || { events: [], links: [] };
      all[hid] = { events: [...cur2.events, ev], links: [...cur2.links, ln] };
      try { localStorage.setItem(LS, JSON.stringify(all)); } catch (e) {}
      return this.wheel(hid);
    }
    throw new Error('공개본에서는 사건을 추가할 수 없습니다.');
    const res = await fetch(`/api/wheel/${encodeURIComponent(hid)}/events`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ parent_id: parent_id || null, text, direction }),
    }).catch(() => { throw new Error('서버에 연결하지 못했습니다.'); });
    if (!res.ok) throw new Error(`사건을 저장하지 못했습니다 (${res.status}).`);
    return res.json();
  },
  resetMockEvents() { try { localStorage.removeItem(LS); } catch (e) {} },
};
