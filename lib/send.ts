// 딱지 보내기. 맛집을 고른 사람이 차를 가져오는 친구에게 링크 하나를 보낸다. 친구는 가입 없이 열어 딱지부터 받는다.
import type { Verdict } from './verdict';

// 글은 보내는 사람의 말투로 적는다. 얼마로 바뀌는지는 적지 않는다: 딱지를 쳐서 넘겨야 나온다.
export type Sent = { name: string; v: Verdict; when: string; url: string; ai?: boolean };   // when: "내일 저녁 7시", ai: 추천한 AI가 과태료라는 말은 하지 않은 가게인가
export function ticketText({ name, v, when, ai }: Omit<Sent, 'url'>): string {
  const top = v.tone === 'fine' ? `앞에 차 대면 딱지 ${v.won}만 원이래.` : v.tone === 'maybe' ? `근처가 어린이 보호구역이라 구역 안에 대면 딱지 ${v.won}만 원이래.` : '차 어디에 댈지 미리 봐 둬.';
  return `${when} ${name}, ${top}${ai ? ' 추천한 AI는 그 말은 쏙 뺐더라.' : ''} 넘기면 값이 바뀐대.`;
}
// 받은 사람이 돌려주는 말
export const replyText = (lot: string) => (lot ? `딱지 넘겼어. ${lot}에 댈게.` : '딱지 넘겼어. 근처 주차장 찾아서 댈게.');

// 휴대폰이면 보내기 창을 띄우고, 아니면 복사한다. 돌려주는 말은 화면에 한 줄로 알린다.
//   당겨 뜯은 손짓을 '누른 것'으로 쳐 주지 않는 브라우저에서는 둘 다 막힌다(NotAllowedError). 그때는 TORN을 돌려주고, 화면은 뜯은 딱지를 든 창(SendSheet)을 올려 한 번 누르게 한다
export const TORN = 'torn';
export const canShare = () => !!navigator.share && matchMedia('(pointer: coarse)').matches;
async function pass(what: ShareData, copied: string, sent = '', pulled = false): Promise<string> {
  const phone = canShare();
  try {
    if (phone) { await navigator.share(what); return sent; }
    await navigator.clipboard.writeText([what.text, what.url].filter(Boolean).join('\n'));
    return copied;
  } catch (e) {
    const why = (e as Error)?.name;
    return why === 'AbortError' ? '' : pulled && why === 'NotAllowedError' ? TORN : '보내지 못했어요. 주소창의 주소를 복사해 주세요.';
  }
}
// pulled: 단추를 누르지 않고 딱지를 당겨 뜯어서 보낼 때
export const sendTicket = (s: Sent, pulled = false) => pass({ title: `${s.name} 딱지`, text: ticketText(s), url: s.url }, '딱지를 복사했어요. 메신저에 붙여 보내세요.', '보냈어요. 친구가 넘기면 댈 곳이 나와요.', pulled);
export const sendReply = (lot: string) => pass({ text: replyText(lot) }, '답을 복사했어요. 메신저에 붙여 보내세요.');
