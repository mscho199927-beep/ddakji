import type { Metadata } from 'next';
import SearchView from '@/components/SearchView';
import { site } from '@/lib/data';
import { regionGroups } from '@/lib/groups';
import { ogHome, share } from '@/lib/share';

export const metadata: Metadata = share(
  '가게 찾기',
  'AI가 추천한 가게와 전국 가게 약 272만 곳을 이름으로 찾아 그 앞의 주정차 금지 구역과 과태료를 봅니다. 검색어는 기기 밖으로 나가지 않습니다.',
  '/search/', ogHome, '가게 이름으로 찾기',
);

export default function Page() {
  const d = site();
  return <SearchView week={d.week} total={d.models.length} groups={regionGroups(d.regions)} />;
}
