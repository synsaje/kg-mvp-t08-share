import { api, MOCK, NOTICE } from './api.js';
import { parseHash, getTheme, setTheme, themeQ } from './theme.js';
import { h, clear, loadingView, stateView } from './util.js';
import * as packet from './views/packet.js';
import * as cld from './views/cld.js';
import * as wheel from './views/wheel.js';
import * as gaps from './views/gaps.js';
import * as map from './views/map.js';
import * as signals from './views/signals.js';
import * as home from './views/home.js';
import * as megatrend from './views/megatrend.js';
import { initI18n } from './i18n.js';

const ROUTES = { home, map, packet, cld, wheel, gaps, signals, megatrend };
const view = document.getElementById('view');
document.getElementById('notice-text').textContent = NOTICE;
if (MOCK) document.getElementById('mockflag').hidden = false;

initI18n(); // 한/영 전환(화면 문구만)

/* 밝기 전환 */
document.getElementById('theme').addEventListener('click', () => {
  const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  try { localStorage.setItem('kg-theme', next); } catch (e) {}
});

/* 용어 툴팁: 마우스·키보드 초점 모두 */
const tip = document.getElementById('tip');
function showTip(el) {
  tip.textContent = el.getAttribute('data-tip');
  const r = el.getBoundingClientRect();
  tip.classList.add('on');
  const w = tip.offsetWidth;
  tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
  const below = r.bottom + 8 + tip.offsetHeight < innerHeight;
  tip.style.top = (below ? r.bottom + 8 : r.top - tip.offsetHeight - 8) + 'px';
  el.setAttribute('aria-describedby', 'tip');
}
const hideTip = () => tip.classList.remove('on');
document.addEventListener('mouseover', (e) => { const t = e.target.closest?.('[data-tip]'); if (t && t.getAttribute('data-tip')) showTip(t); });
document.addEventListener('mouseout', (e) => { if (e.target.closest?.('[data-tip]')) hideTip(); });
document.addEventListener('focusin', (e) => { const t = e.target.closest?.('[data-tip]'); if (t && t.getAttribute('data-tip')) showTip(t); });
document.addEventListener('focusout', hideTip);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideTip(); });

/* 해시 라우터: #/packet/H01, #/cld/node/V01, #/cld/loop/R1, #/wheel/V01, #/gaps */
let token = 0, themes = [];
/* 주제 선택기: 13개 주제 칩. 준비 안 된 주제는 흐리게 + "준비 중" */
const themebar = document.getElementById('themebar');
function drawThemebar() {
  const cur = getTheme(), t0 = themes.find((t) => t.id === cur);
  themebar.replaceChildren(
    h('div', { class: 'themebar-in' },
      h('div', { class: 'th-head' }, h('b', null, '주제'),
        h('button', { type: 'button', class: 'th-toggle', 'aria-expanded': String(themebar.classList.contains('open')), 'aria-controls': 'th-chips',
          onclick: () => { const o = themebar.classList.toggle('open'); themebar.querySelector('.th-toggle').setAttribute('aria-expanded', String(o)); } },
          '주제 ', h('span', { class: 'th-caret', 'aria-hidden': 'true' }, '▾')),
        h('span', { class: 'th-now', 'aria-live': 'polite' }, t0 ? `${t0.name} · 가설 ${t0.n_hyp}개 · 신호 ${t0.n_signal}건${t0.ready ? '' : ' · 준비 중(초안 없음)'}` : cur)),
      h('div', { class: 'th-chips', id: 'th-chips', role: 'group', 'aria-label': '주제 13개 중 하나 고르기' },
        themes.map((t) => h('button', { type: 'button', class: 'th-chip' + (t.ready ? '' : ' pending'), 'aria-pressed': String(t.id === cur), 'data-theme': t.id,
          title: `${t.name} — 가설 ${t.n_hyp}개 · 신호 ${t.n_signal}건${t.ready ? '' : ' · 준비 중'}`, onclick: () => chooseTheme(t.id) },
          h('span', { class: 'tn' }, String(t.ord)), t.name, t.ready ? null : h('span', { class: 'soon' }, '준비 중'))))));
}
function chooseTheme(id) {
  themebar.classList.remove('open'); // 좁은 화면에서는 고르면 접는다
  if (id === getTheme()) { drawThemebar(); return; }
  setTheme(id);
  const { parts } = parseHash(), name = ROUTES[parts[0]] ? parts[0] : 'packet';
  location.hash = `#/${name}?theme=${id}`; // 이슈·변수 ID는 주제마다 다르므로 하위 경로는 버리고 첫 항목으로
}
function syncTabs() { document.querySelectorAll('.tab').forEach((a) => { a.href = `#/${a.dataset.route}${themeQ()}`; }); }
async function route() {
  const { parts: all, theme } = parseHash();
  if (theme && /^T\d{2}$/.test(theme) && theme !== getTheme()) setTheme(theme);
  const parts = all;
  const name = !parts.length ? 'home' : ROUTES[parts[0]] ? parts[0] : 'packet';
  document.body.classList.toggle('is-home', name === 'home');
  document.body.classList.toggle('no-theme', name === 'megatrend');
  const params = parts.slice(1);
  if (name !== 'home' && !location.hash.includes('theme=')) history.replaceState(null, '', `#/${parts.join('/') || name}${themeQ()}`); // 새로고침·공유해도 같은 주제
  syncTabs(); drawThemebar();
  document.querySelectorAll('.tab').forEach((a) => {
    if (a.dataset.route === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  const my = ++token;
  clear(view).append(loadingView());
  try {
    const node = await ROUTES[name].render(params, { go });
    if (my !== token) return;
    clear(view); node.classList.add('view-in'); view.append(node);
    ROUTES[name].after?.(node);
  } catch (err) {
    if (my !== token) return;
    console.error(err);
    clear(view).append(stateView('error', '화면을 불러오지 못했습니다', `${err.message || err} ${MOCK ? '' : '백엔드가 아직 없다면 주소 끝에 ?mock=1 을 붙여 예시 데이터로 볼 수 있습니다.'}`,
      h('button', { class: 'btn primary', type: 'button', onclick: route }, '다시 시도')));
  }
}
export function go(hash) { location.hash = hash; }
document.addEventListener('langchange', () => { api.themes().then((r) => { themes = r.themes || []; drawThemebar(); }).catch(() => {}); route(); }); // 지도 글자는 JS가 줄바꿈하므로 다시 그린다
window.addEventListener('hashchange', () => { window.scrollTo(0, 0); route(); });
api.themes().then((r) => { themes = r.themes || []; drawThemebar(); }).catch(() => {});
route();
