import type { Metadata, Viewport } from 'next';
import { NavCount } from '@/components/Back';
import { BASE, SITE_URL } from '@/lib/links';
import { ogHome, share } from '@/lib/share';
import './screens.css';

const title = '딱지 값 · AI가 추천한 맛집 앞에 차 대면 얼마짜리 딱지?';
const description = '주차 딱지를 진짜 딱지처럼 칩니다. AI가 추천한 맛집 앞에 차를 대면 붙는 8만 원짜리를, 휴대폰을 탁 내려쳐 싼 값으로 넘깁니다. 약속 전날 밤, 차를 가져오는 친구에게 한 장 떼어 보내세요.';

const { alternates: _own, ...shared } = share(title, description, '/', ogHome, '이번 주 딱지 값과 8만 원짜리 딱지 한 장');      // 정식 주소(canonical)는 페이지마다 따로 단다
export const metadata: Metadata = {
  metadataBase: SITE_URL ? new URL(SITE_URL + '/') : undefined,
  ...shared,
  title: { default: title, template: '%s · 딱지 값' },
  icons: { icon: `${BASE}/icon.svg` },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#FFFFFF' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <link rel="stylesheet" href={`${BASE}/fonts/pretendard/pretendard.css`} />
        <link rel="stylesheet" href={`${BASE}/phone.css`} />{/* app/globals.css 를 그대로 옮긴 것(tools/copy-fonts.mjs) */}
      </head>
      <body><NavCount />{children}</body>
    </html>
  );
}
