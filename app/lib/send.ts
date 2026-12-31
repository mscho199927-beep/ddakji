// 딱지 보내기. 차를 가져오는 사람에게 링크 하나를 보낸다. 받은 사람은 가입 없이 열어 딱지와 댈 곳을 본다.
import type { Verdict } from './verdict';

export type Sent = { name: string; v: Verdict; lot: string; url: string };
export function ticketText({ name, v, lot }: Pick<Sent, 'name' | 'v' | 'lot'>): string {
  const top = v.tone === 'fine' ? `${name} 앞 길가에 대면 딱지 ${v.won}만 원이에요.` : v.tone === 'maybe' ? `${name} 근처에 어린이 보호구역이 있어요. 구역 안에 대면 ${v.won}만 원이에요.` : `${name} 갈 때 볼 주차 안내예요.`;
  return lot ? `${top} ${v.won ? '대신 ' : ''}${lot}에 대세요.` : top;
}
// 휴대폰이면 보내기 창을 띄우고, 아니면 주소를 복사한다. 돌려주는 말은 화면에 한 줄로 알린다.
export async function sendTicket(s: Sent): Promise<string> {
  const text = ticketText(s);
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title: `${s.name} 딱지`, text, url: s.url }); return ''; }
    await navigator.clipboard.writeText(`${text}\n${s.url}`);
    return '딱지를 복사했어요. 메신저에 붙여 보내세요';
  } catch (e) { return (e as Error)?.name === 'AbortError' ? '' : '보내지 못했어요. 주소창의 주소를 복사해 주세요'; }
}
