// 딱지 보내기. 맛집을 고른 사람이 차를 가져오는 친구에게 링크 하나를 보낸다. 친구는 가입 없이 열어 딱지부터 받는다.
import type { Verdict } from './verdict';

// 글은 보내는 사람의 말투로 적는다. 얼마로 바뀌는지는 적지 않는다: 딱지를 쳐서 넘겨야 나온다.
export type Sent = { name: string; v: Verdict; when: string; url: string };                 // when: "내일 저녁 7시"
export function ticketText({ name, v, when }: Omit<Sent, 'url'>): string {
  const top = v.tone === 'fine' ? `앞에 차 대면 딱지 ${v.won}만 원이래.` : v.tone === 'maybe' ? `근처가 어린이 보호구역이라 구역 안에 대면 딱지 ${v.won}만 원이래.` : '차 어디에 댈지 미리 봐 둬.';
  return `${when} ${name}, ${top} 탁 쳐서 넘기면 값이 바뀐대.`;
}
// 받은 사람이 돌려주는 말
export const replyText = (lot: string) => (lot ? `딱지 넘겼어. ${lot}에 댈게.` : '딱지 넘겼어. 근처 주차장 찾아서 댈게.');

// 휴대폰이면 보내기 창을 띄우고, 아니면 복사한다. 돌려주는 말은 화면에 한 줄로 알린다.
//   당겨 뜯은 손짓을 '누른 것'으로 쳐 주지 않는 브라우저에서는 보내기 창이 뜨지 않으므로(NotAllowedError), 아래의 단추를 눌러 달라고 알린다
async function pass(what: ShareData, copied: string, sent = ''): Promise<string> {
  const phone = !!navigator.share && matchMedia('(pointer: coarse)').matches;
  try {
    if (phone) { await navigator.share(what); return sent; }
    await navigator.clipboard.writeText([what.text, what.url].filter(Boolean).join('\n'));
    return copied;
  } catch (e) {
    const why = (e as Error)?.name;
    return why === 'AbortError' ? '' : phone && why === 'NotAllowedError' ? '뜯었어요. 아래 검은 단추를 누르면 친구에게 가요' : '보내지 못했어요. 주소창의 주소를 복사해 주세요';
  }
}
export const sendTicket = (s: Sent) => pass({ title: `${s.name} 딱지`, text: ticketText(s), url: s.url }, '딱지를 복사했어요. 메신저에 붙여 보내세요', '보냈어요. 친구가 넘기면 댈 곳이 나와요');
export const sendReply = (lot: string) => pass({ text: replyText(lot) }, '답을 복사했어요. 메신저에 붙여 보내세요');
