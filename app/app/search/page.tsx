import type { Metadata } from 'next';
import SearchView from '@/components/SearchView';

export const metadata: Metadata = {
  title: '가게 찾기',
  description: 'AI가 권한 가게와 전국 가게 약 272만 곳을 이름으로 찾아 그 앞의 주정차 금지 구역과 과태료를 봅니다. 검색어는 기기 밖으로 나가지 않습니다.',
  alternates: { canonical: './search/' },
};

export default function Page() {
  return <SearchView />;
}
