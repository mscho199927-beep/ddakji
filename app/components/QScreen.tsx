// 한 지역의 AI 추천 가게 화면. 지역 화면(/r/…, 맛집부터 보여 준다)과 질문 화면(/q/…)이 함께 쓴다.
import Link from 'next/link';
import { site } from '@/lib/data';
import { fullRegion } from '@/lib/groups';
import type { QPage, RegionPage } from '@/lib/site';
import { LEAF_NAME } from '@/lib/types';
import { Back } from './Back';
import QList from './QList';
import RegionSave from './RegionSave';
import { absolute, storePath } from '@/lib/links';
import { Icon, Ld, Notice, SourceLine } from './ui';

export default function QScreen({ q, region, week }: { q: QPage; region: RegionPage | undefined; week: string }) {
  const name = region ? fullRegion(region) : q.region.name;
  const order = Object.keys(LEAF_NAME);                                                    // 맛집, 카페, 한식, 양식, 중식, 일식 차례
  const leaves = (region?.qs.map(x => ({ slug: x.slug, leaf: x.leaf })) ?? [{ slug: q.slug, leaf: q.leaf }]).sort((a, b) => order.indexOf(a.leaf) - order.indexOf(b.leaf));
  return (
    <main className="page">
      <div className="top">
        <Back />
        <span className="top-r">
          <Link href="/search/" aria-label="가게 이름으로 찾기"><Icon name="search" /></Link>
        </span>
      </div>
      <p className="who"><b>{name}</b><span>AI에게 “{q.text}”라고 물었어요</span></p>
      {region && site().hoods.includes(region.slug) && <RegionSave slug={region.slug} name={name} week={week} />}
      <QList q={q} leaves={leaves} />
      <SourceLine question={q.slug} place={[q.leaf, q.region.slug]} week={q.week} note={`AI ${q.models.length}곳이 추천한 ${q.answers.length}번 가운데 ${q.park}번은 주차를 말했고, 주차 금지 구역을 알려 준 것은 ${q.answers.filter(a => a.ban).length}번이에요. 가게 순서는 AI가 말한 순서예요`} />
      <Notice>딱지에 적힌 값은 가게 건물에서 30m 안에 있는 버스정류소·횡단보도·소방시설 구역의 과태료 기준 금액이에요(승용차, 8~20시, 2시간 안). 가게의 잘못이 아니라 그 자리의 규칙입니다. <Link href="/method/"><u>판정 기준</u></Link></Notice>
      <Ld data={{ '@type': 'ItemList', name: `${name} ${LEAF_NAME[q.leaf] ?? ''} AI 추천 가게`, numberOfItems: q.stores.length, itemListElement: q.stores.slice(0, 30).map((s, i) => ({ '@type': 'ListItem', position: i + 1, name: s.name, url: absolute(storePath(s)) })) }} />
    </main>
  );
}
