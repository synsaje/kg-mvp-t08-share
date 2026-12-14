/* 대문: 첫 화면(파도). 파도는 파급을 비유한 장식 그림이다. */
import { h } from '../util.js';

const W = 1440, H = 300;

/* 사인파 한 겹의 SVG 경로. 좌우로 한 주기씩 더 그려서 평행이동으로 이어 붙인다. */
function wavePath(base, amp, period, phase) {
  const step = period / 24, pts = [];
  for (let x = -period; x <= W + period; x += step) {
    pts.push(`${x.toFixed(1)},${(base + amp * Math.sin((2 * Math.PI * x) / period + phase)).toFixed(1)}`);
  }
  const x0 = -period, x1 = W + period + (pts.length ? 0 : 0);
  return { line: 'M' + pts.join(' L'), area: 'M' + pts.join(' L') + ` L${x1.toFixed(1)},${H} L${x0},${H} Z` };
}

/* 뒤에서 앞으로: 3차 → 2차 → 1차 → 미래 신호. 앞쪽일수록 높고 빠르고 밝다. */
const LAYERS = [
  { cls: 'w3', base: 120, amp: 16, period: 900, phase: 1.2, dur: 46, fill: '#14384F', op: 1 },
  { cls: 'w2', base: 150, amp: 22, period: 760, phase: 0.4, dur: 34, fill: '#216A86', op: 0.85 },
  { cls: 'w1', base: 184, amp: 30, period: 640, phase: 2.1, dur: 25, fill: '#2B93A8', op: 0.92 },
  { cls: 'w0', base: 226, amp: 40, period: 520, phase: 0.0, dur: 18, fill: '#7FE0D2', op: 1, foam: true },
];

function waves() {
  const svg = h('svg:svg', { class: 'hero-waves', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'xMidYMax slice', 'aria-hidden': 'true', focusable: 'false' });
  svg.append(farLayer(svg));
  for (const L of LAYERS) {
    const { line, area } = wavePath(L.base, L.amp, L.period, L.phase);
    const g = h('svg:g', { class: 'wave ' + L.cls, style: `--p:${L.period}px;--d:${L.dur}s` },
      h('svg:path', { d: area, fill: L.fill, 'fill-opacity': L.op }),
      L.foam ? h('svg:path', { d: line, fill: 'none', stroke: '#E9FFFB', 'stroke-opacity': '.85', 'stroke-width': '2.2', 'stroke-linejoin': 'round' }) : null);
    svg.append(g);
  }
  return svg;
}

/* 하늘과 먼 바다. 별은 깜박이고, 달은 뜰 때마다 상현에서 하현으로 차오르다 이지러진다.
   배와 섬은 파도 뒤 수평선 너머로 아주 천천히 흘러가며, 종류·크기·방향·속도는 나타날 때마다 무작위로 정한다. */
const STARS = [[8, 8, 0, 7], [17, 22, 3, 9], [26, 6, 5, 8], [34, 17, 1, 10], [43, 9, 6, 7], [52, 24, 2, 9], [61, 7, 4, 11], [69, 19, 7, 8], [77, 11, 1, 9], [85, 26, 5, 10], [92, 8, 3, 7], [96, 20, 6, 8], [12, 34, 8, 9], [47, 36, 2, 10], [74, 33, 4, 8]];

/* 배 13종(가로 60 × 세로 40, 흘수선 y≈34~38) */
const SHIPS = [
  'M6 34H54L46 38H13Z M30 4V32H12Z M33 10V32H48Z',                                   // 돛단배
  'M6 34H54L46 38H13Z M22 8V32H8Z M36 4V32H24Z M39 12V32H52Z',                       // 스쿠너
  'M4 32Q30 42 56 30L52 36H10Z M20 6L30 8V30H16Z M34 10L44 12L46 30H34Z',            // 정크선
  'M2 30H58L52 38H8Z M40 18H52V30H40Z M44 12H50V18H44Z M12 20H14V30H12Z M22 20H24V30H22Z', // 화물선
  'M0 31H60L56 38H4Z M46 20H54V31H46Z M8 28H40V31H8Z',                               // 유조선
  'M2 30H58L54 38H6Z M8 22H20V30H8Z M21 24H33V30H21Z M34 20H44V30H34Z M48 16H54V30H48Z', // 컨테이너선
  'M2 30H58L50 38H8Z M8 24H50V30H8Z M14 18H44V24H14Z M22 12H38V18H22Z M30 6H35V12H30Z', // 크루즈선
  'M8 32H50L44 38H14Z M34 22H44V32H34Z M20 10H22V32H20Z M10 22L21 12V16Z',          // 어선
  'M4 32H56L50 38H10Z M12 26H48V32H12Z M20 16H25V32H20Z M32 16H37V32H32Z M22 14Q26 8 30 10Q34 6 38 8Q36 12 32 12Q28 14 22 14Z', // 증기선
  'M2 26Q6 34 14 36H46Q54 34 58 26Q50 32 30 32Q10 32 2 26Z M29 6H31V32H29Z M31 8H48V24H31Z', // 바이킹선
  'M6 28H52L46 38H12Z M44 20H54V28H44Z M20 4H22V28H20Z M32 6H34V28H32Z M13 6H29V20H13Z M26 8H40V22H26Z', // 갤리온
  'M10 32H50L46 38H14Z M24 22H40V32H24Z M30 14H34V22H30Z',                          // 예인선
  'M12 34H52L46 38H16Z M28 4Q48 14 42 32H28Z M26 8V32H10Z',                          // 요트
];
/* 섬 13종(가로 160 × 세로 50, 바닥 y=50) */
const ISLES = [
  'M0 50Q30 20 80 18Q130 20 160 50Z',                                                // 둥근 언덕
  'M0 50L40 28L58 36L84 8L110 34L130 26L160 50Z',                                    // 쌍봉
  'M10 50L62 24L72 10H88L98 24L150 50Z',                                             // 화산
  'M10 50Q20 44 40 44H120Q142 44 150 50Z M64 44H66V28H64Z M56 28Q65 20 74 28Q65 24 56 28Z M100 44H102V30H100Z M93 30Q101 23 109 30Q101 27 93 30Z', // 야자 산호섬
  'M0 50L20 34L34 10L44 32L56 20L70 36L90 26L110 40L130 30L160 50Z',                 // 바위 첨탑
  'M0 50L20 40L50 34L90 32L120 36L160 46V50Z',                                       // 긴 능선
  'M0 50V30L40 26L90 22L100 30Q130 40 160 50Z',                                      // 절벽
  'M10 50Q50 34 100 38Q130 40 150 50Z M88 38L91 14H95L98 38Z M90 10H96V14H90Z',       // 등대섬
  'M0 50Q14 38 30 50Z M44 50Q64 24 90 50Z M104 50Q116 42 130 50Z M134 50Q144 44 160 50Z', // 군도
  'M4 50L24 24H124L150 50Z',                                                         // 테이블 지형
  'M0 50Q10 30 24 28Q30 20 40 26Q50 14 62 24Q76 10 92 22Q110 16 122 30Q146 34 160 50Z', // 숲 언덕
  'M0 50Q8 22 30 20Q44 22 52 40Q80 48 108 40Q116 22 130 20Q152 22 160 50Z',          // 만 둘레
  'M20 50L40 30H120L140 50Z M70 30V16H78V20H84V16H92V30Z',                           // 성이 선 바위섬
];
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

/* 파도 svg 안, 맨 뒷 파도 바로 뒤에 깔리는 층. 하나가 끝나면 쉬었다가 새로 뽑는다. */
function farLayer(svg) {
  const g = h('svg:g', { class: 'far-layer', 'aria-hidden': 'true' });
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const spawn = (kind, first) => {
    if (!svg.isConnected && !first) return;            // 대문을 떠났으면 멈춘다
    const isShip = kind === 'ship';
    const d = pick(isShip ? SHIPS : ISLES), vw = isShip ? 60 : 160, vh = isShip ? 40 : 50;
    const depth = rnd(0, 1);                            // 0=가까움, 1=아주 멂(작고 더 흐리고 더 높이)
    const sc = (isShip ? rnd(0.55, 1.0) : rnd(0.7, 1.5)) * (1 - depth * 0.35);
    const dir = Math.random() < 0.5 ? 1 : -1;
    const yBase = 112 + depth * -8 + rnd(0, 6);         // 맨 뒷 파도 마루 뒤에 선체 아랫부분이 가려진다
    const peak = (isShip ? 0.42 : 0.38) - depth * 0.16; // 가장 진할 때의 투명도(아스라이)
    const dur = (isShip ? rnd(150, 230) : rnd(230, 340)) * 1000;
    const x0 = dir > 0 ? -vw * sc - 60 : W + 60, x1 = dir > 0 ? W + 60 : -vw * sc - 60;
    const inner = h('svg:path', { d, fill: depth > 0.5 ? '#6D9DB0' : '#5B90A5', transform: `translate(${dir > 0 ? 0 : vw * sc} ${yBase - vh * sc}) scale(${dir * sc} ${sc})` });
    const el = h('svg:g', { class: 'far', style: `filter:blur(${(0.6 + depth * 1.1).toFixed(2)}px);opacity:0` }, inner);
    g.append(el);
    if (still) { el.style.opacity = String(peak); el.style.transform = `translateX(${rnd(300, 1100)}px)`; return; }
    const anim = el.animate([
      { transform: `translateX(${x0}px)`, opacity: 0 },
      { transform: `translateX(${x0 + (x1 - x0) * 0.2}px)`, opacity: peak, offset: 0.2 },
      { transform: `translateX(${x0 + (x1 - x0) * 0.8}px)`, opacity: peak, offset: 0.8 },
      { transform: `translateX(${x1}px)`, opacity: 0 }], { duration: dur, easing: 'linear', fill: 'forwards' });
    if (first) anim.currentTime = dur * rnd(0.25, 0.7);  // 첫 화면에도 이미 떠 있게
    anim.onfinish = () => { el.remove(); setTimeout(() => spawn(kind, false), rnd(2000, 14000)); };
  };
  spawn('ship', true); spawn('isle', true);
  if (!still) setTimeout(() => spawn('ship', false), rnd(20000, 50000)); // 가끔 배 두 척
  return g;
}

/* 달: 뜰 때마다 상현(오른쪽이 밝음) → 보름 → 하현(왼쪽이 밝음)으로 변한다. phase 0.25=상현, 0.5=보름, 0.75=하현 */
function moonPath(p, r) {
  const c = Math.cos(2 * Math.PI * p), rx = Math.abs(c) * r, waxing = p < 0.5;
  const sweepOuter = waxing ? 1 : 0, sweepTerm = waxing ? (c > 0 ? 0 : 1) : (c > 0 ? 1 : 0);
  return `M${r} 0A${r} ${r} 0 0 ${sweepOuter} ${r} ${2 * r}A${rx.toFixed(2)} ${r} 0 0 ${sweepTerm} ${r} 0Z`;
}
function moon() {
  const R = 20;
  const lit = h('svg:path', { fill: '#FFF1C4', d: moonPath(0.25, R) });
  const svg = h('svg:svg', { class: 'moon', viewBox: `0 0 ${2 * R} ${2 * R}`, width: 46, height: 46, 'aria-hidden': 'true', focusable: 'false' },
    h('svg:circle', { cx: R, cy: R, r: R, fill: '#FFF1C4', 'fill-opacity': '.07' }), lit);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still) { svg.style.opacity = '.6'; return svg; }
  const LIFE = 90000;                                       // 한 번 떠서 지기까지 90초
  const rise = () => {
    if (!svg.isConnected) return;
    const x = rnd(62, 90), y = rnd(7, 18); svg.style.left = x + '%'; svg.style.top = y + '%';
    const t0 = performance.now();
    const a = svg.animate([{ opacity: 0, transform: 'translateX(30px)' }, { opacity: 0.8, offset: 0.2 }, { opacity: 0.8, offset: 0.8 }, { opacity: 0, transform: 'translateX(-50px)' }], { duration: LIFE, easing: 'linear', fill: 'forwards' });
    const tick = (now) => {
      if (!svg.isConnected) return;
      const f = Math.min(1, (now - t0) / LIFE);
      lit.setAttribute('d', moonPath(0.25 + 0.5 * f, R));
      if (f < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    a.onfinish = () => setTimeout(rise, rnd(8000, 25000));
  };
  setTimeout(rise, 800);
  return svg;
}
function sky() {
  return h('div', { class: 'hero-sky', 'aria-hidden': 'true' },
    STARS.map(([x, y, dl, du]) => h('span', { class: 'star', style: `left:${x}%;top:${y}%;--dl:-${dl}s;--du:${du}s` })),
    moon());
}

/* 떠오르는 신호 점: 위치와 속도는 고정값(무작위 없이 재현 가능) */
const DOTS = [[6, 0, 9], [13, 3, 11], [21, 1, 8], [29, 5, 12], [37, 2, 10], [46, 6, 9], [54, 0, 13], [62, 4, 8], [71, 2, 11], [79, 6, 10], [87, 1, 9], [94, 5, 12]];
function dots() {
  return h('div', { class: 'hero-dots', 'aria-hidden': 'true' },
    DOTS.map(([x, delay, dur], i) => h('span', { class: 'sd', style: `left:${x}%;--dl:-${delay}s;--du:${dur}s;--sz:${i % 3 === 0 ? 7 : 5}px` })));
}

// 중요도와 영향이 큰 순서. 마지막 칸은 그림 파일 번호(img/purpose-N.png)이며 순서를 바꿔도 그림은 내용을 따라간다.
const PURPOSES = [
  ['파급 효과 분석', '한 신호가 1차, 2차, 3차로 번지는 경로를 따라가고, 개입해 볼 만한 지점을 짚습니다.', false, 2],
  ['시나리오 작성 지원', '핵심 불확실성과 변수의 상태 조합을 정리해, 시나리오 초안을 세울 틀을 제공합니다.', false, 1],
  ['전략 도출 지원', '번지는 경로에서 개입해 볼 지점을 골라, 전략 후보로 정리합니다.', true, 8],
  ['이머징 이슈 리포트 작성 지원', '이슈마다 근거 신호, 관련 변수, 되풀이되는 순환 구조를 한 묶음(이슈 패킷)으로 모아 리포트 작성을 돕습니다.', false, 3],
  ['변화 감지와 공백 점검', '신호가 쌓이며 달라지는 곳을 살피고, 근거가 비어 있는 영역을 드러내 다음 수집 방향을 정합니다.', false, 4],
  ['돌발변수 대응', '예상 밖의 충격이 어디까지 번지는지 시험하고, 대응안을 미리 준비합니다.', true, 7],
  ['워게임 시나리오 지원', '미래 신호가 만드는 환경을 시나리오 카드로 내보내, 워게임의 무대로 씁니다.', true, 6],
  ['투자 가설 점검', '투자 가설이 기대는 전제와 반증 지표, 시나리오별 민감도를 한 장부로 정리합니다.', true, 5],
];

function purposes() {
  return h('section', { class: 'purpose', 'aria-labelledby': 'purpose-h' },
    h('h2', { id: 'purpose-h' }, '무엇을 위해 만들었나'),
    h('p', { class: 'purpose-lead' }, '미래 신호를 읽는 일은 신호를 모으는 데서 끝나지 않습니다. 신호들이 서로 어떻게 맞물려 어디로 이어지는지 볼 수 있어야 시나리오와 전략을 세울 수 있습니다.'),
    h('ul', { class: 'purpose-grid' }, PURPOSES.map(([t, d, soon, img], i) =>
      h('li', { class: 'pcard' },
        h('img', { class: 'pimg', src: `img/purpose-${img}.png`, alt: '', loading: 'lazy', width: 960, height: 640, onerror: (e) => e.target.remove() }),
        h('div', { class: 'pbody' },
          h('span', { class: 'pn', 'aria-hidden': 'true' }, String(i + 1)), soon ? h('span', { class: 'psoon' }, '준비 중') : null, h('h3', null, t), h('p', null, d))))),
    h('p', { class: 'purpose-more' }, h('a', { href: '#/megatrend' }, '메가트렌드에서 약신호까지, 신호의 층 구조 보기 →')));

}

function credit() {
  return h('footer', { class: 'home-credit' },
    h('p', { class: 'hc-name' }, h('strong', null, '윤기영')),
    h('p', { class: 'hc-role' }, '한국외국어대학교 겸임교수 · 에프엔에스컨설팅 미래전략연구소장 · The Futures 편집인'),
    h('p', { class: 'hc-mail' }, '문의 ', h('a', { href: 'mailto:synsaje@gmail.com' }, 'synsaje@gmail.com')));
}

export async function render() {
  const chain = h('ol', { class: 'hero-chain', 'aria-label': '파급의 순서' },
    [['미래 신호', 'c0'], ['1차 파급', 'c1'], ['2차 파급', 'c2'], ['3차 파급', 'c3'], ['...', 'c4']].map(([t, c], i) =>
      h('li', { class: c }, i ? h('span', { class: 'arr', 'aria-hidden': 'true' }, '→') : null, h('span', { class: 'chip', 'aria-label': c === 'c4' ? '3차 이후에도 파급이 이어집니다' : null }, t))));

  return h('div', { class: 'home' },
    h('section', { class: 'hero', 'aria-labelledby': 'hero-h' },
      sky(), waves(), dots(),
      h('div', { class: 'hero-copy' },
        h('p', { class: 'hero-kicker' }, 'HORIZON SCANNING · 미래 시그널 사전 · 인과관계지도 · 미래전개도'),
        h('h1', { id: 'hero-h' }, '미래 신호가 어디까지 번지는가'),
        h('p', { class: 'hero-lead' },
          '호라이즌 스캐닝으로 모은 신호를 가설과 변수로 정리하고, 변수 사이의 원인과 결과를 이어, 미래 신호가 번져 가는 경로를 시나리오로 그립니다.'),
        chain,
        h('p', { class: 'hero-flag' }, h('b', null, '검토용 초안, 미검증'), ' · 사람이 따져 볼 후보 경로이며 예측이 아닙니다.')),
      h('p', { class: 'hero-note' }, '미래 변화를 위험이 아닌 기회로 만들어 드리겠습니다.')),
    purposes(),
    credit());
}

