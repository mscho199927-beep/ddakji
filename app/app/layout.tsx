import type { Metadata, Viewport } from 'next';
import { NavCount } from '@/components/Back';
import { BASE, SITE_URL } from '@/lib/links';
import { ogHome, share } from '@/lib/share';
import './globals.css';

const title = '딱지 값 · AI 추천 맛집, 앞에 차 대도 될까';
const description = 'AI가 추천한 맛집과 카페를 지역별로 보여 주고, 그 가게 앞에 차를 대도 되는지, 과태료가 얼마인지, 대신 어디에 대면 되는지 가기 전에 지도로 알려 줍니다. 가게 이름으로 전국 가게도 찾을 수 있습니다. 출처 GenRank.com.';

const { alternates: _own, ...shared } = share(title, description, '/', ogHome, '딱지 값: AI가 추천한 맛집, 앞에 차 대도 될까요?');      // 정식 주소(canonical)는 페이지마다 따로 단다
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
      </head>
      <body><NavCount />{children}</body>
    </html>
  );
}
