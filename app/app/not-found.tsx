import Link from 'next/link';
import { Logo, TabBar } from '@/components/ui';

export default function NotFound() {
  return (
    <main className="page">
      <div className="top"><Logo /><span /></div>
      <section className="state">
        <h1 className="h-big">주소를 찾지 못했어요</h1>
        <p className="lead">가게가 이번 주 AI 답에서 빠졌거나 주소가 바뀌었을 수 있어요.</p>
        <p className="pills gap"><Link className="pill" href="/search/">가게 찾기</Link><Link className="pill" href="/">첫 화면</Link></p>
      </section>
      <TabBar at="" />
    </main>
  );
}
