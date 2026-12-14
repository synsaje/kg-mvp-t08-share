// 영어본 데이터: 영어 모드면 API에 lang=en 을 붙인다. 서버는 *_en 컬럼이 채워진 문구만 영어로 바꾸고, 빈 것은 한국어를 그대로 돌려 준다.
// i18n.js(화면 문구 사전)와는 독립이다. 언어 상태는 <html lang>을 읽는다.
export const dataLang = () => (document.documentElement.lang === 'en' ? 'en' : 'ko');
export function withLang(path) {
  if (dataLang() !== 'en') return path;
  return path + (path.includes('?') ? '&' : '?') + 'lang=en';
}

// 데이터값(코드성 문구) 영어 표시용. 영어 모드에서만 바꾸고, 사전에 없으면 한국어를 그대로 쓴다.
const DATA_EN = { '간접': 'Indirect', '직접': 'Direct', '약신호': 'Weak signal', '이머징 이슈': 'Emerging issue', '전체': 'All', '약신호 / 보류': 'Weak signal / On hold' };
export const trData = (s) => (dataLang() === 'en' && DATA_EN[s]) || s;

// 언어 전환 버튼을 누르면 주소의 ?lang= 도 함께 바꾼다(새로고침·공유해도 같은 언어). 첫 로딩 때는 주소를 건드리지 않는다.
let _first = true;
document.addEventListener('langchange', (e) => {
  if (_first) { _first = false; return; }
  try {
    const u = new URL(location.href);
    u.searchParams.set('lang', e.detail === 'en' ? 'en' : 'ko');
    history.replaceState(history.state, '', u.toString());
  } catch (err) { /* 주소 갱신 실패는 무시 */ }
});
