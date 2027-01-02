import type { Metadata, Viewport } from 'next';
import { NavCount } from '@/components/Back';
import { BASE, SITE_URL } from '@/lib/links';
import { ogHome, share } from '@/lib/share';
import './screens.css';

const title = '딱지 값 · 주차 얘기는 쏙 뺀 AI 앞으로 끊는 과태료 딱지';
const description = '맛집만 추천하고 그 앞에 차를 대면 과태료라는 말은 안 한 AI 앞으로 딱지를 끊습니다. 약속 전날 밤, 뜯은 조각은 차 가져올 친구에게, 남은 고지서는 ChatGPT·Gemini·Claude에 보내 사과문을 받으세요.';

const { alternates: _own, ...shared } = share(title, description, '/', ogHome, '받는 이가 AI인 8만 원짜리 딱지 한 장');      // 정식 주소(canonical)는 페이지마다 따로 단다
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
