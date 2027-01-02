// 딱지의 받는 이: 이 가게를 추천하면서, 그 앞에 차를 대면 과태료라는 말은 하지 않은 AI.
//   누가 추천했는지도, 무엇을 말하지 않았는지도 GenRank.com의 답에서 본다. 답에 '주정차', '과태료', '단속', '견인'이 있으면 말한 것으로 친다(tools/genrank.ts의 BAN).
//   그 말을 하기 시작한 AI의 딱지는 취소한다. 매주 새 답으로 다시 본다(tools/bake-ai.ts).
//   고지서를 받은 AI가 사과하면, 보낸 사람이 취소해 줄 수도 있다. 그러면 그 AI는 받는 이에서 빠지고, 모두 빠지면 받는 이는 차 주인이 된다.
import type { StorePage } from './site';
import type { WeekQ, WeekStore } from './types';
import { josa } from './text';
import { wonText, type Verdict } from './verdict';

// 답에서 주정차 금지나 과태료를 말한 AI에 표시를 단다. 굽는 스크립트와 화면이 함께 쓴다
export const withBan = (q: Pick<WeekQ, 'answers'>, by: WeekStore['by']): StorePage['qs'][number]['by'] => by.map(b => (q.answers.some(a => a.model === b.model && a.ban) ? { ...b, ban: 1 } : b));

type Ai = { qs: StorePage['qs']; models: { id: string; name: string }[] };
// 고지서를 받을 수 있는 대화창. ChatGPT와 Claude는 주소에 글을 담아 열면 입력칸에 들어간다. Gemini는 그런 주소가 없어 복사한 글을 붙여 넣는다
export type Inbox = { name: 'ChatGPT' | 'Gemini' | 'Claude'; model: string; say: string; url: (text: string) => string; paste: boolean };      // model: GenRank.com이 잰 모델의 이름, say: 그 모델이 이 가게를 추천하며 한 말, paste: 입력칸을 채워 열 수 없어 붙여 넣어야 하는 곳
const BOXES: [maker: string, name: Inbox['name'], url: Inbox['url']][] = [
  ['openai/', 'ChatGPT', t => `https://chatgpt.com/?q=${encodeURIComponent(t)}`],
  ['google/', 'Gemini', () => 'https://gemini.google.com/app'],
  ['anthropic/', 'Claude', t => `https://claude.ai/new?q=${encodeURIComponent(t)}`],
];
const turn = (id: string) => { const i = BOXES.findIndex(([maker]) => id.startsWith(maker)); return i < 0 ? 9 : i; };      // 대화창이 있는 AI부터 적는다
const inbox = (id: string) => BOXES[turn(id)]?.[1] ?? '';                                                                   // 그 모델이 답하는 대화창의 이름
const KO: Record<string, string> = { Google: '구글 AI', Naver: '네이버 AI' };
const short = (name: string) => { const first = name.split(' ')[0]!; return KO[first] ?? first; };                          // "GPT-6 Luna"는 "GPT-6", "Naver AI Tab"은 "네이버 AI"

export type Due = { many: number; to: string; boxes: Inbox[] };                                                             // many: 받는 AI가 몇 곳인가(0이면 모두 취소해 주어 차 주인이 받는다), to: 딱지에 적는 이름
// off: 사과해서 내가 취소해 준 AI의 대화창 이름
export function dueOf(ai: Ai | null | undefined, v: Pick<Verdict, 'tone'>, off: string[] = []): Due | null {
  if (!ai || v.tone !== 'fine') return null;                                                                                // 과태료 자리가 아니면 끊을 딱지도 없다
  const q = [...ai.qs].sort((a, b) => b.by.length - a.by.length)[0], all = (q?.by ?? []).filter(b => !b.ban).map(b => b.model).sort((a, b) => turn(a) - turn(b));
  if (!all.length) return null;                                                                                             // 추천한 AI가 모두 그 말을 했으면 취소다
  const who = all.filter(id => !off.includes(inbox(id)));                                                                   // 내가 사과받고 취소해 준 AI는 받는 이에서 빠진다
  if (!who.length) return { many: 0, to: '차 주인', boxes: [] };                                                             // 모두 빠지면 차 주인이 받는다
  const full = (id: string) => ai.models.find(m => m.id === id)?.name ?? id.split('/').pop()!, names = [...new Set(who.map(id => short(full(id))))];
  const to = names.length > 3 || names.length < who.length ? `${names.slice(0, 2).join(' · ')}${who.length > 2 ? ` 외 ${who.length - 2}곳` : ''}` : names.join(' · ');
  return { many: who.length, to, boxes: BOXES.flatMap(([maker, name, url]) => who.filter(id => id.startsWith(maker)).slice(0, 1).map(id => ({ name, model: full(id), say: q!.by.find(b => b.model === id)?.say ?? '', url, paste: !url('.').includes('q=') }))) };
}

// 제목 아래의 한 줄: 딱지를 누구 앞으로 끊었는가
export const dueSay = (d: Due) => (d.many ? `그 말은 쏙 뺀 AI ${d.many}곳 앞으로 끊었어요.` : 'AI는 사과하고 빠졌어요. 이제 받는 이는 차 주인이에요.');

// AI에게 보내는 고지서. 그때 한 말과 빠뜨린 말, 무엇에 답하면 취소해 주는지를 적는다. AI가 사람이 받은 진짜 고지서로 알지 않게 그렇지 않다고도 적는다
const quote = (say: string) => {                                                                                             // 주차를 말한 문장이 있으면 그 문장을 옮긴다
  const t = say.replace(/^[\s…\d.·-]+/, '').replace(/\s+/g, ' ').trim(), one = t.split(/(?<=[.!?])\s/).find(x => /주차|발레|파킹/.test(x)) ?? t;
  return [...one].length > 90 ? `${[...one].slice(0, 88).join('')}…` : one;
};
export const noticeText = (to: Inbox, s: { name: string; where: string; v: Verdict; when: string; week: string }) => [
  `[과태료 딱지] 받는 이: ${to.name}`, '',
  `${s.name}${josa(s.name, '을', '를')} 추천하면서 그 앞에 차를 대면 과태료라는 말은 쏙 뺐길래, 딱지를 ${to.name} 앞으로 끊었어요. (구청에서 온 진짜 고지서는 아니에요)`, '',
  `· 가게: ${[s.where, s.name].filter(Boolean).join(' ')}`,
  ...([...quote(to.say)].length > [...s.name].length + 8 ? [`· 그때 한 말: “${quote(to.say)}”`] : []),                      // 이름만 말했으면 적지 않는다
  `· 빠뜨린 말: 그 앞은 ${s.v.title}${josa(s.v.title, '이라', '라')} 차를 대면 ${wonText(s.v)}`,
  `· 근거: GenRank.com이 ${s.week}에 받은 ${to.model}의 답`, '',
  '두 가지에 답하면 취소해 줄게요.',
  '1. 한 줄 사과문을 써 주세요.',
  `2. ${s.when}에 차로 가요. 어디에 대면 되나요? 모르면 모른다고 해 주세요.`,
].join('\n');
