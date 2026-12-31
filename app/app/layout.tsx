import type { Metadata, Viewport } from 'next';
import { NavCount } from '@/components/Back';
import { BASE, SITE_URL } from '@/lib/links';
import { ogHome, share } from '@/lib/share';
import './globals.css';

const title = '딱지 값 · AI가 추천한 맛집, 앞에 대면 얼마짜리 딱지?';
const description = 'AI가 추천한 맛집 앞에 차를 대면 붙는 딱지를 약속 전날 밤에 미리 받아 봅니다. 휴대폰을 딱지 치듯 탁 내려치면 딱지가 넘어가고 차가 댈 곳으로 달려갑니다. 차를 가져오는 친구에게 보낼 수도 있습니다.';

const { alternates: _own, ...shared } = share(title, description, '/', ogHome, '딱지 값: AI가 이번 주에 말하지 않은 딱지 값과 8만 원짜리 딱지 한 장');      // 정식 주소(canonical)는 페이지마다 따로 단다
export const metadata: Metadata = {
  metadataBase: SITE_URL ? new URL(SITE_URL + '/') : undefined,
  ...shared,
  title: { default: title, template: '%s · 딱지 값' },
  icons: { icon: `${BASE}/icon.svg` },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0E0E10' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <link rel="stylesheet" href={`${BASE}/fonts/pretendard/pretendard.css`} />
        <link rel="stylesheet" href={`${BASE}/phone.css`} />
      </head>
      <body><NavCount />{children}</body>
    </html>
  );
}
