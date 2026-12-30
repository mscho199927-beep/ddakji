import type { Metadata } from 'next';
import Link from 'next/link';
import SavedView from '@/components/SavedView';
import { Back } from '@/components/Back';
import { Icon } from '@/components/ui';
import { site } from '@/lib/data';

export const metadata: Metadata = { title: '저장', description: '저장한 가게와 지역. 가입 없이 이 기기에만 저장됩니다.', alternates: { canonical: '/saved/' } };

export default function Page() {
  return (
    <main className="page">
      <div className="top"><Back /><Link href="/search/" aria-label="가게 찾기"><Icon name="search" /></Link></div>
      <h1 className="h-ask">저장한 가게와 지역</h1>
      <SavedView week={site().week} />
    </main>
  );
}
