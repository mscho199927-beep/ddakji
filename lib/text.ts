// 이름을 견줄 때 쓰는 꼴. 띄어쓰기와 기호를 떼고 소문자로 바꾼다. 굽는 스크립트와 화면이 함께 쓴다.
const PUNCT = /[\s\-_·.,&'"’‘`()\[\]\/!?:+*~#@|]/g;
export const norm = (s: string) => s.normalize('NFKC').toLowerCase().replace(PUNCT, '');

// 만 원 단위 금액을 글자로
export const won = (man: number) => `${man}만 원`;

// 11836 -> 1억 1,836만 원
export function bigWon(man: number) {
  const eok = Math.floor(man / 10000), rest = man % 10000;
  return `${[eok ? `${eok.toLocaleString()}억` : '', rest || !eok ? `${rest.toLocaleString()}만` : ''].filter(Boolean).join(' ')} 원`;
}

// 77600 -> 7만 7,600원
export function moneyText(won: number) {
  const man = Math.floor(won / 10000), rest = won % 10000;
  return !rest ? `${man}만 원` : `${man ? `${man}만 ` : ''}${rest.toLocaleString()}원`;
}

// 줄 끝에서 "4만 / 원", "12월 / 27일"로 갈라지지 않게 붙인다
export const nb = (s: string) => s.replace(/(\d억|\d만|\d월) (?=\d|원)/g, '$1\u00a0');

// 2026-12-27 -> 12월 27일
export function md(date: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  return m ? `${+m[2]}월 ${+m[3]}일` : date;
}
