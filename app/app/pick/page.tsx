import type { Metadata } from 'next';
import PickView from '@/components/PickView';

export const metadata: Metadata = {
  title: '지도에서 자리 고르기',
  description: '자료에 없는 가게는 지도에서 자리를 직접 골라 그 둘레의 주정차 금지 구역과 주차장을 봅니다.',
  alternates: { canonical: './pick/' },
};

export default function Page() {
  return <PickView />;
}
