'use client';
// AI에게 사과받기. 한 번에 하나씩 묻는다: 어느 AI에게 사과받을까요? 보내고 돌아오면, 사과했나요?
//   누르면 고지서 글이 입력칸에 든 채로 그 AI가 열린다. 입력칸을 채워 열 수 없는 곳(Gemini)도 있어 글은 언제나 복사해 둔다.
//   사과해서 취소해 주면 그 AI는 딱지의 받는 이에서 빠진다.
import { useState } from 'react';
import type { Inbox } from '@/lib/ai';
import { nb } from '@/lib/text';
import { wonText, type Verdict } from '@/lib/verdict';
import Low from './Low';

type Props = { boxes: Inbox[]; sent: string[]; name: string; v: Verdict; text: (to: Inbox) => string; onSent: (to: Inbox) => void; onHeard: (to: Inbox, off: boolean) => void; onClose: () => void };      // sent: 이미 보낸 대화창의 이름
export default function AiSheet({ boxes, sent, name, v, text, onSent, onHeard, onClose }: Props) {
  const [held, setHeld] = useState(false);                                                  // 글을 복사하지 못하는 브라우저에서는 복사했다고 적지 않는다
  const [heard, setHeard] = useState<Inbox | null>(null);                                   // 방금 보냈거나 답을 들은 AI
  const send = (to: Inbox) => {                                                             // 새 창은 링크가 연다. 복사가 끝나기를 기다리지 않는다
    navigator.clipboard?.writeText(text(to)).then(() => setHeld(true), () => undefined); onSent(to);
    setTimeout(() => setHeard(to), 600);
  };
  if (heard) return (
    <Low key="heard" ask={`${heard.name}가 사과했나요?`} label="AI의 사과문을 보고 정하기" onClose={onClose}>
      <p className="sub">취소해 줘도 그 앞에 차를 대면 딱지는 차 주인이 받아요.</p>
      <div className="low-cal">
        <button className="btn" onClick={() => onHeard(heard, true)}>사과했어요, 취소해 주기</button>
        <button className="pill" onClick={() => onHeard(heard, false)}>안 했어요, 그대로 두기</button>
      </div>
      {held && <p className="low-tip">고지서 글을 복사해 뒀어요. {heard.paste ? '입력칸에 붙여 넣으세요.' : '입력칸이 비었으면 붙여 넣으세요.'}</p>}
    </Low>
  );
  return (
    <Low key="send" ask="어느 AI에게 사과받을까요?" label="AI에게 사과받기" onClose={onClose}>
      <div className="low-bill">
        <svg className="tk-teeth" aria-hidden="true"><line x1="3" y1="0" x2="3" y2="100%" /></svg>
        <dl>
        <div><dt>추천한 곳</dt><dd>{name}</dd></div>
        <div><dt>빠뜨린 말</dt><dd>그 앞은 {v.title}, <span className="keep">딱지 {nb(wonText(v))}</span></dd></div>
        <div><dt>취소하려면</dt><dd>한 줄 사과문, 그리고 댈&nbsp;곳</dd></div>
        </dl>
      </div>
      <div className="low-cal">
        {boxes.map((b, i) => <a key={b.name} className={i ? 'pill' : 'btn'} href={b.url(text(b))} target="_blank" rel="noopener" onClick={() => send(b)}>{b.name}에 {sent.includes(b.name) ? '다시 ' : ''}보내기</a>)}
        {boxes.filter(b => sent.includes(b.name)).map(b => <button key={b.name} className="pill" onClick={() => setHeard(b)}>{b.name}의 답을 봤어요</button>)}
      </div>
      <p className="low-tip">{boxes.every(b => b.paste) ? `누르면 고지서 글이 복사돼요. ${boxes[0]!.name}가 열리면 붙여 넣으세요.` : `누르면 고지서 글이 입력칸에 들어간 채로 열려요.${boxes.some(b => b.paste) ? ' Gemini에는 붙여 넣으세요.' : ''}`}</p>
    </Low>
  );
}
