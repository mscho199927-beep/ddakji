import type { Metadata } from 'next';
import ShopScreen from '@/components/ShopScreen';

export const metadata: Metadata = {
  title: '가게 앞에 차를 세우면',
  description: '전국 가게 약 272만 곳의 건물 둘레에 있는 금지 구역과 가까운 주차장을 봅니다. 위치는 소상공인시장진흥공단 상가(상권)정보 기준입니다.',
  robots: { index: false },
};

export default function Page() {
  return <ShopScreen />;
}
