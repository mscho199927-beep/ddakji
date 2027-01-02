// AI가 추천한 가게. 주소의 slug는 GenRank.com의 가게 slug와 같다. 빌드 때 HTML로 만든다.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import StoreView from '@/components/StoreView';
import { Ld } from '@/components/ui';
import { plainSlug, site } from '@/lib/data';
import { storeHead } from '@/lib/heads';
import { absolute } from '@/lib/links';
import { fromPage } from '@/lib/storeData';

export const dynamicParams = false;
export function generateStaticParams() {
  return Object.keys(site().stores).map(slug => ({ slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = site().stores[plainSlug((await params).slug)];
  return s ? storeHead(s) : {};
}

export default async function Page({ params }: Props) {
  const d = site();
  const s = d.stores[plainSlug((await params).slug)];
  if (!s) notFound();
  const geo = s.place ? { geo: { '@type': 'GeoCoordinates', latitude: s.place.lat, longitude: s.place.lng }, address: { '@type': 'PostalAddress', addressCountry: 'KR', addressRegion: s.where || s.region.name } } : {};
  return (<>
    <StoreView data={fromPage(s, d.models, d.shopsAsOf)} />
    <Ld data={{ '@type': s.leaf === 'places-cafes' ? 'CafeOrCoffeeShop' : 'Restaurant', name: s.name, url: absolute(`/e/${encodeURIComponent(s.slug)}/`), ...geo }} />
  </>);
}
