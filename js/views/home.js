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
  { cls: 'w3', base: 120, amp: 16, period: 900, phase: 1.2, dur: 46, fill: '#1C4A66', op: 0.75 },
  { cls: 'w2', base: 150, amp: 22, period: 760, phase: 0.4, dur: 34, fill: '#216A86', op: 0.85 },
  { cls: 'w1', base: 184, amp: 30, period: 640, phase: 2.1, dur: 25, fill: '#2B93A8', op: 0.92 },
  { cls: 'w0', base: 226, amp: 40, period: 520, phase: 0.0, dur: 18, fill: '#7FE0D2', op: 1, foam: true },
];

function waves() {
  const svg = h('svg:svg', { class: 'hero-waves', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'xMidYMax slice', 'aria-hidden': 'true', focusable: 'false' });
  for (const L of LAYERS) {
    const { line, area } = wavePath(L.base, L.amp, L.period, L.phase);
    const g = h('svg:g', { class: 'wave ' + L.cls, style: `--p:${L.period}px;--d:${L.dur}s` },
      h('svg:path', { d: area, fill: L.fill, 'fill-opacity': L.op }),
      L.foam ? h('svg:path', { d: line, fill: 'none', stroke: '#E9FFFB', 'stroke-opacity': '.85', 'stroke-width': '2.2', 'stroke-linejoin': 'round' }) : null);
    svg.append(g);
  }
  return svg;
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
      waves(), dots(),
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

