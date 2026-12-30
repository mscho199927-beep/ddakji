import type { Metadata } from 'next';
import Link from 'next/link';
import SavedView from '@/components/SavedView';
import { Icon, Logo, TabBar } from '@/components/ui';
import { site } from '@/lib/data';

export const metadata: Metadata = { title: '저장', description: '저장한 가게와 지역. 가입 없이 이 기기에만 저장됩니다.', alternates: { canonical: './saved/' } };

export default function Page() {
  return (
    <main className="page">
      <div className="top"><Logo /><Link href="/search/" aria-label="가게 찾기"><Icon name="search" /></Link></div>
      <h1 className="h-big">저장</h1>
      <SavedView week={site().week} />
      <TabBar at="/saved/" />
    </main>
  );
}
