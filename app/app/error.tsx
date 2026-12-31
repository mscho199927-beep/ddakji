'use client';
// 화면을 그리다가 오류가 나면 이 화면이 대신 나온다. 흰 화면으로 멈춰 있지 않게 다시 여는 단추와 첫 화면으로 가는 길을 둔다.
import { SAY } from '@/lib/load';
import { BASE } from '@/lib/links';

export default function Crash({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="page">
      <section className="state" role="alert">
        <h1 className="h-ask">{SAY.crash}</h1>
        <p className="lead">다시 열면 대개 돌아와요. 담아 둔 가게와 약속은 이 휴대폰에 그대로 있어요.</p>
        <p className="pills gap"><button className="pill on" onClick={reset}>{SAY.again}</button><a className="pill" href={`${BASE}/`}>첫 화면으로</a></p>
      </section>
    </main>
  );
}
