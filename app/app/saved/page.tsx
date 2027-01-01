import type { Metadata } from 'next';
import Link from 'next/link';
import SavedView from '@/components/SavedView';
import { Back } from '@/components/Back';
import { Icon } from '@/components/ui';
import { site } from '@/lib/data';

export const metadata: Metadata = { title: '내 딱지', description: '넘겨서 내 것이 된 딱지와 담아 둔 가게. 가입 없이 이 휴대폰에만 모입니다.', alternates: { canonical: '/saved/' } };

export default function Page() {
  return (
    <main className="page">
      <div className="top"><Back /><Link href="/search/" aria-label="가게 찾기"><Icon name="search" /></Link></div>
      <h1 className="h-ask">내 딱지</h1>
      <SavedView week={site().week} />
    </main>
  );
}
