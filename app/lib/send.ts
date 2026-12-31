// 딱지 보내기. 차를 가져오는 사람에게 링크 하나를 보낸다. 받은 사람은 가입 없이 열어 딱지와 댈 곳을 본다.
import type { Verdict } from './verdict';

// 글은 보내는 사람의 말투로 적는다. 댈 곳은 적지 않는다: 딱지를 넘겨야 나온다.
export type Sent = { name: string; v: Verdict; when: string; url: string };                 // when: "내일 저녁 7시"
export function ticketText({ name, v, when }: Omit<Sent, 'url'>): string {
  const top = v.tone === 'fine' ? `앞에 대면 딱지 ${v.won}만 원이래.` : v.tone === 'maybe' ? `근처가 어린이 보호구역이라 구역 안에 대면 딱지 ${v.won}만 원이래.` : '차 어디에 댈지 미리 봐 둬.';
  return `${when} ${name}, ${top} 탁 쳐서 넘기면 댈 곳 나와.`;
}
// 받은 사람이 돌려주는 말
export const replyText = (lot: string) => (lot ? `딱지 넘겼어. ${lot}에 댈게.` : '딱지 넘겼어. 근처 주차장 찾아서 댈게.');

// 휴대폰이면 보내기 창을 띄우고, 아니면 복사한다. 돌려주는 말은 화면에 한 줄로 알린다.
async function pass(what: ShareData, copied: string): Promise<string> {
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share(what); return ''; }
    await navigator.clipboard.writeText([what.text, what.url].filter(Boolean).join('\n'));
    return copied;
  } catch (e) { return (e as Error)?.name === 'AbortError' ? '' : '보내지 못했어요. 주소창의 주소를 복사해 주세요'; }
}
export const sendTicket = (s: Sent) => pass({ title: `${s.name} 딱지`, text: ticketText(s), url: s.url }, '딱지를 복사했어요. 메신저에 붙여 보내세요');
export const sendReply = (lot: string) => pass({ text: replyText(lot) }, '답을 복사했어요. 메신저에 붙여 보내세요');
