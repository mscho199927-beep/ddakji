// 링크를 공유할 때 뜨는 제목, 설명, 그림. 그림 파일은 tools/bake-og.ts 가 빌드 전에 구워 public/og 에 둔다.
// 화면과 굽는 스크립트가 그림 이름을 똑같이 짓도록 이름 짓는 법을 이 파일에만 둔다.
import type { Metadata } from 'next';
import type { StorePage } from './site';

export const OG_W = 1200, OG_H = 630;
export const OG_NAMED = 3;                     // AI가 이만큼 넘게 추천한 가게는 가게 이름이 든 그림을 따로 굽는다. 나머지는 값이 같은 가게끼리 그림 하나를 함께 쓴다

export const ogHome = 'home';
export const ogRegion = (slug: string) => `r-${slug}`;
export const ogQuestion = (slug: string) => `q-${slug}`;
export const ogLeaf = (key: string) => `c-${key}`;
export const ogWeek = (week: string) => `w-${week}`;
export function ogStore(s: Pick<StorePage, 'slug' | 'ai' | 'door'>) {
  if (s.ai >= OG_NAMED) return `e-${s.slug}`;
  const d = s.door, curb = d.amount === 0 && d.curb ? `line${d.curb}` : '';
  return `door-${d.amount === null ? 'ask' : curb || (d.kind ? `${d.kind}${d.amount}` : 'none')}-ai${s.ai}`;
}

export function share(title: string, description: string, path: string, image: string, alt = title): Metadata {       // alt: 그림을 말로 적은 것
  const pic = { url: `/og/${encodeURIComponent(image)}.png`, width: OG_W, height: OG_H, alt };
  return {
    title, description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, siteName: '딱지 값', locale: 'ko_KR', type: 'website', images: [pic] },
    twitter: { card: 'summary_large_image', title, description, images: [pic] },
  };
}
