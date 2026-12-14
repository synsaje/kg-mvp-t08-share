import { h, pageHead } from '../util.js';
import { api } from '../api.js';
import { trData } from '../i18n_data.js';

// 정의는 호라이즌 스캐닝 판정 기준(KY-horizon-scanning 2장)과 아키텍처 문서 6.5 '상위' 관계를 따른다.
const LAYERS = [
  ['메가트렌드', '장기적·구조적 방향을 가진 큰 변화', '오래 이어지고 여러 영역을 바꿉니다. 한 주의 기사나 보도량 증가로는 판정하지 않습니다. 새 신호는 대개 "기존 메가트렌드의 새 국면"으로 읽습니다.', 'L0'],
  ['트렌드', '메가트렌드 아래에서 한 영역에 나타나는 방향 있는 변화', '큰 흐름이 특정 산업이나 제도에서 구체적으로 드러난 모습입니다.', 'L1'],
  ['이머징 이슈', '복수의 약신호가 묶여 새 이슈로 떠오르는 상태', '서로 독립적인 징후가 이어지고, 사회·정책·산업 논의가 막 생기기 시작한 단계입니다.', 'L2'],
  ['약신호', '지금은 희소하지만 앞으로 중요해질 수 있는 징후', '주류 담론이 아니고 소수 출처에서만 보입니다. 가장 아래층에서 모든 판단의 재료가 됩니다.', 'L3'],
];

function ladder() {
  return h('ol', { class: 'mt-ladder', 'aria-label': '메가트렌드에서 약신호까지의 위계' },
    LAYERS.map(([name, def, desc, cls]) =>
      h('li', { class: `mt-layer ${cls}` },
        h('div', { class: 'mt-name' }, name),
        h('div', { class: 'mt-body' }, h('strong', null, def), h('p', null, desc)))));
}

function role(mt) {
  const rows = [
    ['약신호 · 이머징 이슈', '사전에 올라 있습니다', '신호 1,186건이 122개 가설에 배정되어 있고, 가설마다 근거 신호가 있습니다.', 'on'],
    ['변수 · 인과 연결', '사전에 올라 있습니다', '가설에서 뽑은 변수 217개를 원인과 결과로 이어 지도를 그렸습니다.', 'on'],
    ['트렌드 · 메가트렌드', mt ? '후보를 올렸습니다' : '준비 중입니다', mt ? `수집한 메가트렌드 신호 ${mt.total}건을 AI가 가려 메가트렌드 후보 ${mt.megatrends.length}개로 묶고, 이슈(가설) ${mt.n_hyp}개 중 ${mt.n_hyp_linked}개를 그 아래에 이었습니다.` : '수집 자료에는 있으나 아직 사전에 올리지 않았습니다. 이슈가 어느 메가트렌드 아래에 있는지는 이 화면에서 볼 수 없습니다.', mt ? 'on' : 'soon'],
  ];
  return h('ul', { class: 'mt-role' }, rows.map(([t, s, d, k]) =>
    h('li', { class: `mt-role-card ${k}` }, h('h3', null, t), h('span', { class: 'mt-status' }, s), h('p', null, d))));
}

function cands(mt) {
  const by = {};
  mt.megatrends.forEach((m) => (by[m.theme_name || '기타'] ||= []).push(m));
  const c = mt.counts;
  return h('section', { class: 'mt-sec', 'aria-labelledby': 'mt-h4' },
    h('h2', { id: 'mt-h4' }, `메가트렌드 후보 ${mt.megatrends.length}개`),
    h('p', { class: 'mt-note' }, `수집한 ${mt.total}건을 AI가 하나씩 읽고 가렸습니다. 메가트렌드 ${c['메가트렌드'] || 0}건, 트렌드 ${c['트렌드'] || 0}건, 이슈·사건 ${c['이슈사건'] || 0}건으로 나뉘었고, 메가트렌드로 본 ${c['메가트렌드'] || 0}건을 비슷한 흐름끼리 묶은 것이 아래 후보입니다. 사람이 확인하지 않은 AI 판정이며, 후보 개수와 이슈 연결은 확정이 아닙니다.`),
    Object.entries(by).map(([tn, ms]) => h('div', { class: 'mt-theme' },
      h('h3', null, tn),
      ms.map((m) => h('details', { class: 'mt-cand' },
        h('summary', null, h('strong', null, m.name), h('span', { class: 'mt-cn' }, `이슈 ${m.n_hyp_all ?? m.hyps.length}개 · 신호 ${m.n_signal}건${m.theme2_name ? ' · 관련 ' + m.theme2_name : ''}`)),
        h('p', null, m.summary),
        h('h4', { class: 'mt-sub' }, `이 흐름 아래의 이슈(가설) ${m.n_hyp_all ?? m.hyps.length}개` + (m.n_hyp_all != null && m.n_hyp_all > m.hyps.length ? ` · 이 공개본에는 ${m.hyps.length}개만 보입니다` : '')),
        h('ul', { class: 'mt-hyps' }, m.hyps.map((x) => h('li', null,
          h('a', { href: `#/packet/${x.hyp_id}` }, `${x.hyp_id} · ${x.name}`),
          h('span', { class: 'mt-str ' + (x.strength === '직접' ? 'd' : 'i') }, trData(x.strength)),
          h('em', null, x.reason)))),
        h('h4', { class: 'mt-sub' }, `근거 메가트렌드 신호 ${m.signals.length}건`),
        h('ul', { class: 'mt-sigs' }, m.signals.map((x) => h('li', null, h('span', null, x.sig_name), h('em', null, x.reason)))))))));
}

export async function render() {
  let mt = null;
  try { mt = await api.megatrends(); } catch (e) { mt = null; } // 공개본에는 후보 자료가 없다
  return h('div', { class: 'mt' },
    pageHead('1 · 메가트렌드', '큰 흐름은 어디에 놓이는가',
      '미래 신호는 층을 이룹니다. 맨 위에 시대를 가르는 큰 흐름이 있고, 맨 아래에 아직 희미한 징후가 있습니다. 이 도구는 아래층에서 출발해 위로 올라가는 길을 만드는 중입니다.'),
    h('section', { class: 'mt-sec', 'aria-labelledby': 'mt-h1' },
      h('h2', { id: 'mt-h1' }, '네 개의 층'),
      ladder()),
    h('section', { class: 'mt-sec', 'aria-labelledby': 'mt-h2' },
      h('h2', { id: 'mt-h2' }, '왜 메가트렌드와 이어야 하나'),
      h('ul', { class: 'mt-why' },
        h('li', null, h('strong', null, '이슈의 자리를 알려 줍니다. '), '같은 이슈라도 어느 큰 흐름 아래 있는지에 따라 오래 갈 변화인지 일시적 변화인지 읽는 방식이 달라집니다.'),
        h('li', null, h('strong', null, '주제 사이의 연결을 찾습니다. '), '서로 다른 주제의 변수가 같은 메가트렌드 아래에 있으면, 주제를 넘나드는 인과의 후보가 됩니다.'),
        h('li', null, h('strong', null, '시나리오의 배경이 됩니다. '), '메가트렌드는 시나리오에서 대체로 바뀌지 않는 전제로 놓고, 그 위에서 불확실한 변수의 조합을 따집니다.'))),
    mt ? cands(mt) : null,
    h('section', { class: 'mt-sec', 'aria-labelledby': 'mt-h3' },
      h('h2', { id: 'mt-h3' }, '이 도구에서의 위치'),
      role(mt),
      h('p', { class: 'mt-note' }, '검토용 초안, 미검증. 메가트렌드와의 연결은 만든 뒤에도 AI가 제안한 후보로 표시하고, 사람이 확인한 것과 구분합니다.')));
}
