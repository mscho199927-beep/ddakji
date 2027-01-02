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

// 답 가운데 주차를 말한 것과 과태료를 말한 것을 한 문장으로. 0이면 "없었어요"라고 적는다
export const parkLine = (answers: number, park: number, ban: number) =>
  (!park && !ban ? `AI의 답 ${answers.toLocaleString()}번에 주차 이야기는 없었어요` : `AI의 답 ${answers.toLocaleString()}번 가운데 ${park.toLocaleString()}번이 주차를 말했${ban ? `고, 과태료나 금지 구역을 알려 준 답은 ${ban.toLocaleString()}번이에요` : '지만, 과태료나 금지 구역을 알려 준 답은 없었어요'}`);

// 닫는 괄호나 따옴표와 그 뒤의 조사가 두 줄로 갈라지지 않게 보이지 않는 붙임 글자(U+2060)를 넣는다: "…식)에"
export const glue = (s: string) => nb(s).replace(/([)’”\]])(?=[가-힣])/g, '$1\u2060');

// 2026-12-27 -> 12월 27일
export function md(date: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  return m ? `${+m[2]}월 ${+m[3]}일` : date;
}

// 이름 뒤의 조사: 받침이 있으면 앞의 것, 없으면 뒤의 것. 한글로 끝나지 않는 이름은 받침이 없는 것으로 본다
export const josa = (name: string, a: string, b: string) => (/[가-힣]$/.test(name) && (name.charCodeAt(name.length - 1) - 0xac00) % 28 ? a : b);
