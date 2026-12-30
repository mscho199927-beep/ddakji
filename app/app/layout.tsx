import type { Metadata, Viewport } from 'next';
import { BASE, SITE_URL } from '@/lib/links';
import './globals.css';

const title = '딱지 값 · AI가 권한 가게 앞, 과태료가 얼마인지';
const description = 'AI가 권한 맛집과 카페 앞에 차를 세우면 과태료가 얼마인지, 대신 어디에 대면 되는지 가기 전에 지도로 봅니다. 출처 GenRank.com.';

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
      <body>{children}</body>
    </html>
  );
}
