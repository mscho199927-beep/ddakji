import type { Metadata, Viewport } from 'next';
import { NavCount } from '@/components/Back';
import { BASE, SITE_URL } from '@/lib/links';
import './globals.css';

const title = '딱지 값 · 가게 앞에 차 대도 될까';
const description = '가게 이름을 넣으면 그 앞에 차를 대도 되는지, 과태료가 얼마인지, 대신 어디에 대면 되는지 가기 전에 지도로 봅니다. AI가 추천한 맛집과 카페부터 전국 가게까지. 출처 GenRank.com.';

export const metadata: Metadata = {
  metadataBase: SITE_URL ? new URL(SITE_URL + '/') : undefined,
  title: { default: title, template: '%s · 딱지 값' },
  description,
  openGraph: { title, description, siteName: '딱지 값', locale: 'ko_KR', type: 'website' },
  icons: { icon: `${BASE}/icon.svg` },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0E0E10' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <link rel="stylesheet" href={`${BASE}/fonts/pretendard/pretendard.css`} />
      </head>
      <body><NavCount />{children}</body>
    </html>
  );
}
