// 한 줄 답과 딱지에 적는 말을 정한다. 가게 화면, 첫 화면의 딱지, 받은 딱지가 이 파일 하나를 함께 쓴다.
import { LINE_NAME, LINE_RULE, lineAmount, type CurbKind } from './curb';
import { ZONE_NAME, ZONE_RULE, ZONE_WHY, amount, type Cond, type ZoneKind } from './fines';
import { lotName, type Hit } from './judge';
import { moneyText } from './text';
import type { Pos } from './types';

export type Tone = 'fine' | 'maybe' | 'none' | 'ask' | 'wait';    // 딱지의 모양: 과태료 자리, 구역 안이면, 금지 구역 안 보임, 위치 모름, 살펴보는 중
export type Verdict = {
  won: number;                                                    // 만 원. 0이면 값이 없다
  most?: boolean;                                                 // 빨간 선이나 표지가 있어야 이 금액인 자리(소방시설). 값 앞에 '최대'를 붙인다
  head: [string, string]; why: string; short: string;
  tone: Tone; title: string; rule: string; note: string;          // 딱지에 적는 세 줄: 어떤 자리인가, 규칙, 조건
  brief?: string;                                                 // 받는 이가 적힌 딱지에는 규칙과 조건을 이 한 줄로 적는다. 없으면 규칙만 적는다
};
// 화면 제목 두 줄: "오구반점 앞에 / 내일 차 대면 딱지 최대 8만 원". 첫 화면과 가게 화면이 함께 쓴다. "앞에"까지 한 줄에 안 들어가게 긴 이름은 "앞에"를 아랫줄로 내려 세 줄이 되지 않게 한다
const ASK: Record<Exclude<Tone, 'fine'>, string> = { maybe: '앞이 어린이 보호구역일 수 있어요', none: '앞에 금지 구역이 안 보여요', ask: '위치를 아직 찾지 못했어요', wait: '앞을 살펴보는 중이에요' };
// 굵은 제목 글씨로 적었을 때의 너비(글자 크기의 몇 배). 360px 휴대폰의 한 줄에는 글자 크기의 12배쯤이 들어간다
const wide = (s: string) => [...s].reduce((n, c) => n + (c === ' ' ? 0.23 : /[ㄱ-힣]/.test(c) ? 0.83 : 0.56), 0);
// 딱지 값보다 주차장이 얼마나 싼가(원). 딱지가 안 붙는 자리이거나 요금을 모르면 0
export const lessOf = (v: Pick<Verdict, 'tone' | 'won'>, fee: number | null) => (v.tone === 'fine' && fee !== null ? v.won * 10000 - fee : 0);
export const wonText = (v: Pick<Verdict, 'won' | 'most'>) => `${v.most ? '최대 ' : ''}${v.won}만 원`;
export const fitsHead = (name: string) => wide(`${name} 앞에`) <= 12.05;
// day: 언제 가는가("내일"). 미리 끊는 딱지라서 제목에 때를 적는다. 이름이 길어 "앞에"가 아랫줄로 가면 자리가 없어 뺀다
export const askLines = (name: string, v: Pick<Verdict, 'tone' | 'won' | 'most'>, day = ''): [string, string] => (v.tone !== 'fine' ? [name, ASK[v.tone]] : fitsHead(name) ? [`${name} 앞에`, `${day && `${day} `}차 대면 딱지 ${wonText(v)}`] : [name, `앞에 차 대면 딱지 ${wonText(v)}`]);
// 친구가 보낸 딱지를 열었을 때의 제목: "친구가 화곡영양족발 앞 / 딱지를 보냈어요"
export const sentLines = (name: string): [string, string] => (wide(`친구가 ${name} 앞`) <= 12.05 ? [`친구가 ${name} 앞`, '딱지를 보냈어요'] : [name, '앞 딱지를 친구가 보냈어요']);
// 딱지를 넘기면 제목도 바뀐다: "영남 주차장에 대면 / 7만 6,160원 덜 내요". 값과 이름은 딱지에 적혀 있으니 제목에는 얼마나 덜 내는지를 적는다. 이름이 길면 "가까운 주차장"으로 줄여 두 줄을 지킨다
export function lotLines(alt: { lot: { n: string; fee: number | null }; open: boolean | null } | null, v: Pick<Verdict, 'tone' | 'won'>): [string, string] | null {
  if (!alt) return null;
  const full = lotName(alt.lot.n), name = wide(`${full}에 대면`) <= 12.05 ? full : '가까운 주차장', fee = alt.lot.fee, less = lessOf(v, fee);
  if (alt.open === false) return [`${name}은`, '그 시간에 문을 닫아요'];
  return [`${name}에 대면`, fee === null ? '딱지가 안 붙어요' : less > 0 ? `${moneyText(less)} 덜 내요` : fee === 0 ? '2시간에 0원' : `2시간에 ${fee.toLocaleString()}원`];
}
// 전날 저녁 캘린더에 뜨는 말: 제목은 그 앞이 얼마짜리 자리인지, 설명은 까닭. 댈 곳과 값은 딱지를 넘긴 뒤에 담을 때만 적는다(넘기기 전에는 어디에도 적지 않는다)
export const remindText = (name: string, v: Verdict, when: string, lot: { name: string; min: number; fee: number | null } | null | false): [string, string] => [
  `${name} 가는 날: ${v.tone === 'fine' ? `그 앞은 딱지 ${wonText(v)}` : '주차할 곳 확인'}`,
  `${when}. ${v.short}.${lot ? ` ${lot.name}에 대면 ${lot.fee === null ? '딱지가 안 붙어요' : lot.fee === 0 ? '2시간에 0원' : `2시간에 ${lot.fee.toLocaleString()}원`}(걸어서 ${lot.min}분).` : ' 딱지를 넘기면 값이 바뀌어요.'}`,
];
export type Facts = {
  known: boolean; wait: boolean; pos: Pos | null; hit: Hit | null;
  line: CurbKind | 0; when?: string; missing: string[]; cond: Cond;
};

// 소방시설 둘레는 빨간 선이나 금지 표지가 있는 곳만 8만 원이고, 없으면 일반 금액이다. 자료에는 표지가 있는지가 없어서 조건을 함께 적는다.
export const hydrantNote = (won: number) => `빨간 선·표지 없으면 ${won - 4}만 원이에요.`;

export function verdict(f: Facts): Verdict {
  const { hit, line, pos, cond } = f, door = pos === 'door';
  const where = door ? (hit && hit.gap > 15 ? '가게 문에서 30m 안' : '가게 문 앞') : '가게 건물 둘레';
  const curb = line === 3 ? (door ? '가게 문 앞 길은' : '가게 옆 길은') : door ? '가게 문 앞 길가에' : '가게 옆 길가에';
  if (!f.known) return { won: 0, head: ['가게 위치를', '아직 찾지 못했어요'], why: '', short: '위치 확인 안 됨', tone: 'ask', title: '가게 위치를 아직 찾지 못했어요', rule: '지도에서 자리를 직접 고르면 그 둘레를 보여 드려요.', note: '' };
  if (f.wait) return { won: 0, head: ['가게 둘레를', '살펴보는 중이에요'], why: '', short: '살펴보는 중', tone: 'wait', title: '가게 둘레를 살펴보는 중이에요', rule: '', note: '' };
  if (hit) {
    const won = amount(hit.k, cond);
    if (hit.k === 'school') return {
      won, head: ['가게 근처에', '어린이 보호구역이 있어요'], why: `가게 앞이 구역 안이면 과태료가 ${won}만 원이에요. 표지판과 노면 표시로 확인하세요.`,
      short: `근처에 어린이 보호구역, 구역 안이면 과태료 ${won}만 원`,
      tone: 'maybe', title: '어린이 보호구역 근처', rule: '가게 앞이 구역 안이면 이 금액이에요.', note: cond.time === 'day' ? '8~20시에는 과태료가 세 배예요.' : '20~8시에는 일반 금액이에요.',
    };
    const note = hit.k === 'hydrant' ? hydrantNote(won) : '';
    return { won, most: hit.k === 'hydrant', head: [`${where}에`, `과태료 ${won}만 원 자리가 있어요`], why: [ZONE_RULE[hit.k], note].filter(Boolean).join(' '), short: `${where} ${ZONE_NAME[hit.k]} 구역, 과태료 ${won}만 원`, tone: 'fine', title: ZONE_WHY[hit.k as ZoneKind], rule: '1분만 세워도 신고 대상이에요.', note, ...(hit.k === 'hydrant' ? { brief: `1분이면 신고, 빨간 선 없으면 ${won - 4}만 원` } : {}) };
  }
  if (line) {
    const won = lineAmount(cond), at = f.when ? `${f.when}에 ` : '';
    if (line === 3) return {
      won, head: [curb, '주정차 금지 구간이에요'], why: `${at}세우면 과태료 ${won}만 원이에요. 금지 시간은 현장의 표지판이 먼저예요.`, short: `${curb} 주정차 금지 구간${f.when ? `(${f.when})` : ''}, 과태료 ${won}만 원`,
      tone: 'fine', title: '주정차 금지 구간', rule: f.when ? `${f.when}에 금지예요.` : '지자체가 정한 금지 구간이에요.', note: '금지 시간은 현장의 표지판이 먼저예요.',
    };
    const solid = line === 2;
    return {
      won, head: [curb, `${LINE_NAME[line]}이 있어요`],
      why: solid ? `황색 실선 길가는 주정차 금지예요. 세우면 과태료 ${won}만 원이에요. 표지판에 허용 시간이 적혀 있으면 그 시간에는 세울 수 있어요.` : `황색 점선 길가는 주차 금지예요. 5분 안에 떠나는 정차만 되고, 주차하면 과태료 ${won}만 원이에요.`,
      short: `${curb} ${LINE_NAME[line]}(${LINE_RULE[line]}), 과태료 ${won}만 원`,
      tone: 'fine', title: `${LINE_NAME[line]} 길가`, rule: solid ? '주정차 금지예요.' : '주차 금지예요. 5분 안에 떠나는 정차만 돼요.', note: solid ? '표지판에 허용 시간이 있으면 그 시간에는 세울 수 있어요.' : '',
    };
  }
  const no = f.missing.length ? `${f.missing.join(', ')} 자료는 이 지역에 없어요. ` : '';
  return { won: 0, head: [`${where} 30m 안에`, '금지 구역이 안 보여요'], why: `${no}자료에 없는 금지 구역도 있으니 표지와 노면 표시를 확인하세요.`, short: '가까운 금지 구역 없음', tone: 'none', title: '30m 안에 금지 구역이 안 보여요', rule: '표지와 노면 표시는 도착해서 확인하세요.', note: no.trim() };
}
