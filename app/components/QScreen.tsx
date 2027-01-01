// 한 지역의 AI 추천 가게 화면. 지역 화면(/r/…, 맛집부터 보여 준다)과 질문 화면(/q/…)이 함께 쓴다.
import Link from 'next/link';
import { site } from '@/lib/data';
import { fullRegion } from '@/lib/groups';
import type { QPage, RegionPage } from '@/lib/site';
import { walkMin } from '@/lib/geo';
import { LEAF_NAME } from '@/lib/types';
import QList from './QList';
import RegionTop from './RegionTop';
import { absolute, storePath } from '@/lib/links';
import { Ld, Notice, SourceLine } from './ui';

export default function QScreen({ q, region, week }: { q: QPage; region: RegionPage | undefined; week: string }) {
  const name = region ? fullRegion(region) : q.region.name;
  const order = Object.keys(LEAF_NAME);                                                    // 맛집, 카페, 한식, 양식, 중식, 일식 차례
  const leaves = (region?.qs.map(x => ({ slug: x.slug, leaf: x.leaf })) ?? [{ slug: q.slug, leaf: q.leaf }]).sort((a, b) => order.indexOf(a.leaf) - order.indexOf(b.leaf));
  // 가게마다 가장 가까운 주차장까지 걸어서 몇 분, 2시간 요금. 요금을 모르면 적지 않는다
  const lots = Object.fromEntries(q.stores.flatMap(s => { const l = site().stores[s.slug]?.lots[0]; return l && l.fee !== null ? [[s.slug, [walkMin(l.d), l.fee] as [number, number]]] : []; }));
  return (
    <main className="page">
      <RegionTop slug={q.region.slug} name={name} week={week} hood={!!region && site().hoods.includes(region.slug)} />
      <QList q={q} leaves={leaves} place={name} lots={lots} />
      <SourceLine question={q.slug} place={[q.leaf, q.region.slug]} week={q.week} note={`AI ${q.models.length}곳이 추천한 ${q.answers.length}번 가운데 ${q.park}번은 주차를 말했고, 주차 금지 구역을 알려 준 것은 ${q.answers.filter(a => a.ban).length}번이에요. 위치를 찾은 가게를 먼저, 그 안에서는 AI가 말한 순서로 적었어요`} />
      <Notice>딱지에 적힌 값은 가게 건물에서 30m 안에 있는 버스정류소·횡단보도·소방시설 구역의 과태료 기준 금액이에요(승용차, 8~20시, 2시간 안). 가게의 잘못이 아니라 그 자리의 규칙입니다. <Link href="/method/"><u>판정 기준</u></Link></Notice>
      <Ld data={{ '@type': 'ItemList', name: `${name} ${LEAF_NAME[q.leaf] ?? ''} AI 추천 가게`, numberOfItems: q.stores.length, itemListElement: q.stores.slice(0, 30).map((s, i) => ({ '@type': 'ListItem', position: i + 1, name: s.name, url: absolute(storePath(s)) })) }} />
    </main>
  );
}
