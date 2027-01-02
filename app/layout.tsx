import type { Metadata, Viewport } from 'next';
import { NavCount } from '@/components/Back';
import { BASE, SITE_URL } from '@/lib/links';
import { ogHome, share } from '@/lib/share';
import './screens.css';

const title = '딱지 값 · 내일 갈 맛집 앞 과태료 딱지, 미리 뜯어 친구에게 보내기';
const description = 'AI가 추천한 맛집 앞에 차를 대면 붙을 과태료 딱지를 약속 전날 밤에 미리 뜯어, 차 가져올 친구에게 보냅니다. 친구가 딱지를 넘기면 8만 원이 제대로 댔을 때의 2시간 값으로 바뀌고 길찾기가 나옵니다.';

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
