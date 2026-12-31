import type { Metadata, Viewport } from 'next';
import { NavCount } from '@/components/Back';
import { BASE, SITE_URL } from '@/lib/links';
import { ogHome, share } from '@/lib/share';
import './globals.css';

const title = '딱지 값 · AI가 추천한 맛집, 앞에 대면 얼마짜리 딱지?';
const description = 'AI가 추천한 맛집 앞에 차를 대면 붙는 딱지를 가기 전날 밤에 미리 받아 봅니다. 지도에서 차를 세워 보면 과태료가 얼마인지, 왜인지, 대신 어디에 대면 되는지 나옵니다.';

const { alternates: _own, ...shared } = share(title, description, '/', ogHome, '딱지 값: AI가 추천한 맛집, 앞에 대면 얼마?');      // 정식 주소(canonical)는 페이지마다 따로 단다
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
