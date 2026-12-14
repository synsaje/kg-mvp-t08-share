// 공개본 전용 '전체 조망': 13개 주제의 이름만 보이고 공개 주제(T08)만 열린다. 다른 주제의 변수·연결은 자료에 없다.
import { h, pageHead } from '../util.js';
import { themeQ } from '../theme.js';

export async function render() {
  const res = await fetch('data/map.json');
  if (!res.ok) throw new Error('전체 조망 자료를 불러오지 못했습니다.');
  const m = await res.json();
  const open = m.domains.filter((d) => d.open).length;
  return h('div', { class: 'pm' },
    pageHead('0 · 전체 조망', '13개 주제 가운데 어디를 열었나',
      '이 사전은 13개 주제로 나뉩니다. 전체 조망은 주제들이 서로 어떻게 이어지는지 보여 주는 화면이지만, 이 공개본에서는 주제 하나만 열어 두었습니다. 열린 주제를 누르면 인과순환지도로 이동합니다.'),
    h('ul', { class: 'pm-grid', 'aria-label': `주제 ${m.domains.length}개, 공개 ${open}개` },
      m.domains.map((d) => h('li', { class: 'pm-item' + (d.open ? ' open' : ' closed') },
        d.open
          ? h('a', { class: 'pm-card', href: `#/cld${themeQ()}`, 'aria-label': `${d.name} 열기` },
              h('span', { class: 'pm-no' }, String(d.ord)), h('strong', null, d.name),
              h('span', { class: 'pm-meta' }, `가설 ${d.n_hyp}개 · 신호 ${d.n_signal}건`), h('span', { class: 'pm-tag' }, '공개'))
          : h('div', { class: 'pm-card', 'aria-disabled': 'true' },
              h('span', { class: 'pm-no' }, String(d.ord)), h('strong', null, d.name), h('span', { class: 'pm-tag' }, '비공개'))))),
    h('p', { class: 'pm-note' }, '검토용 초안, 미검증. 비공개 주제의 변수와 연결은 이 공개본에 담겨 있지 않습니다.'));
}
