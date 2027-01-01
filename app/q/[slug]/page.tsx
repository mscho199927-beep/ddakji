// 한 지역, 한 업종의 AI 추천 가게 목록. 주소의 slug는 GenRank.com의 질문 slug와 같다.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import QScreen from '@/components/QScreen';
import { plainSlug, site } from '@/lib/data';
import { ogQuestion, share } from '@/lib/share';

export const dynamicParams = false;
export function generateStaticParams() {
  return Object.keys(site().qs).map(slug => ({ slug }));
}
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const q = site().qs[plainSlug((await params).slug)];
  if (!q) return {};
  const has = q.stores.filter(s => (s.door ?? 0) > 0 || s.curb).length;
  const title = `“${q.text}”에 AI가 추천한 가게 ${q.stores.length}곳, 그 앞에 차를 대도 될까`;
  const description = `AI ${q.models.length}곳이 “${q.text}”라는 질문에 추천한 가게 ${q.stores.length}곳 가운데 ${has}곳은 건물 둘레에 주정차 금지 구역이나 황색선 길가가 있습니다. AI가 주차를 말한 것은 ${q.park}번. 출처 GenRank.com, ${q.week} 측정.`;
  return share(title, description, `/q/${encodeURIComponent(q.slug)}/`, ogQuestion(q.slug), `${q.region.name}에서 AI가 추천한 가게 ${q.stores.length}곳`);
}

export default async function Page({ params }: Props) {
  const d = site(), q = d.qs[plainSlug((await params).slug)];
  if (!q) notFound();
  return <QScreen q={q} region={d.regions.find(r => r.slug === q.region.slug)} week={d.week} />;
}
