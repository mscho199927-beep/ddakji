import type { Metadata, Viewport } from 'next';
import { NavCount } from '@/components/Back';
import { BASE, SITE_URL } from '@/lib/links';
import { ogHome, share } from '@/lib/share';
import './globals.css';

const title = '딱지 값 · AI가 추천한 맛집, 앞에 대면 얼마짜리 딱지?';
const description = 'AI가 추천한 맛집 앞에 차를 대면 붙는 딱지를 약속 전날 밤, 차를 가져오는 친구에게 미리 떼어 보냅니다. 휴대폰을 딱지 치듯 탁 내려치면 8만 원짜리가 싼 값으로 넘어갑니다.';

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
