// 딱지의 받는 이와, 이 기기에서 AI에게 보낸 딱지의 기록. 첫 화면과 가게 화면이 함께 쓴다.
import { useEffect, useState } from 'react';
import { dueOf, type Inbox } from './ai';
import { getBills, setBill, type SentBill } from './local';
import type { StorePage } from './site';
import type { Verdict } from './verdict';

type Cur = { key: string; name: string; path: string; ai: null | (Pick<StorePage, 'qs'> & { models: { id: string; name: string }[] }) };
// fresh: 친구에게 받은 딱지처럼, 내가 취소해 준 것과 상관없이 처음 그대로 보일 때
export function useDue(cur: Cur, v: Verdict, today: string, fresh = false) {
  const [all, setAll] = useState<SentBill[]>([]);
  useEffect(() => { setAll(getBills()); }, []);
  const mine = all.filter(b => b.key === cur.key), due = dueOf(cur.ai, v, fresh ? [] : mine.filter(b => b.off).map(b => b.to));
  const put = (to: Inbox, off: boolean) => setAll(setBill({ key: cur.key, name: cur.name, path: cur.path, to: to.name, won: v.won, day: today, off }));
  return { due, toAi: !!due?.boxes.length, billed: mine.filter(b => !b.off).map(b => b.to), put };
}
// 보낸 뒤, 그리고 사과문을 보고 정한 뒤에 딱지 아래에 나오는 한 줄
export const sentSay = (to: Inbox) => `${to.name}에 보냈어요. 사과했으면 취소해 주세요.`;
export const heardSay = (to: Inbox, off: boolean) => (off ? `${to.name}는 사과해서 빼 줬어요. 차를 대면 차 주인이 받아요.` : `딱지는 그대로 ${to.name} 앞이에요.`);
