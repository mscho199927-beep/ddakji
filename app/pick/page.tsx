import type { Metadata } from 'next';
import PickView from '@/components/PickView';
import { ogHome, share } from '@/lib/share';

export const metadata: Metadata = share(
  '지도에서 자리 고르기',
  '자료에 없는 가게는 지도에서 자리를 직접 골라 그 둘레의 주정차 금지 구역과 주차장을 봅니다.',
  '/pick/', ogHome, '지도에서 자리 고르기',
);

export default function Page() {
  return <PickView />;
}
