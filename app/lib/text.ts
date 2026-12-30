// 이름을 견줄 때 쓰는 꼴. 띄어쓰기와 기호를 떼고 소문자로 바꾼다. 굽는 스크립트와 화면이 함께 쓴다.
const PUNCT = /[\s\-_·.,&'"’‘`()\[\]\/!?:+*~#@|]/g;
export const norm = (s: string) => s.normalize('NFKC').toLowerCase().replace(PUNCT, '');

// 만 원 단위 금액을 글자로
export const won = (man: number) => `${man}만 원`;

// 2026-12-27 -> 12월 27일
export function md(date: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  return m ? `${+m[2]}월 ${+m[3]}일` : date;
}
