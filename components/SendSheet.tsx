'use client';
// 누구에게 보낼까요? 당겨 뜯은 손짓만으로는 보내기 창을 띄워 주지 않는 브라우저(아이폰 사파리)에서, 방금 뜯긴 조각을 보여 주고 한 번만 누르면 보낼 친구를 고르게 한다.
import { canShare } from '@/lib/send';
import Low from './Low';

export default function SendSheet({ name, text, onSend, onClose }: { name: string; text: string; onSend: () => void; onClose: () => void }) {
  return (
    <Low ask="누구에게 보낼까요?" label="뜯은 딱지 보내기" onClose={onClose}>
      <div className="low-torn">
        <svg className="tk-teeth" aria-hidden="true"><line x1="3" y1="0" x2="3" y2="100%" /></svg>
        <b>{name} 딱지</b>
        <p>{text.replace(/만 원/g, '만\u00a0원')}</p>
      </div>
      <button className="btn" onClick={onSend}>{canShare() ? '보낼 친구 고르기' : '딱지 복사하기'}</button>
    </Low>
  );
}
