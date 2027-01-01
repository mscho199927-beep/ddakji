// 앞으로 첫 화면에 나올 가게를 실제 길로 확인해 적는다: npx tsx tools/demo/front-days.ts [며칠]
//   본판의 bake-ai.ts 와 같은 차례와 잣대를 쓴다. 이름과 잰 값은 화면에, 주소 이름은 raw/front-days.txt 에 적는다.
import { readFileSync, writeFileSync } from 'node:fs';
import { ONE_MINUTE } from '../../lib/fines';
import { hitsAt, MAP_RADIUS } from '../../lib/judge';
import type { SiteData } from '../../lib/site';
import { frontPool, turnOf } from '../front';
import { standable } from '../road-check';

const site = JSON.parse(readFileSync('raw/site/pages.json', 'utf8')) as SiteData, weekend = JSON.parse(readFileSync('data/lots-weekend.json', 'utf8'));
const many = +(process.argv[2] ?? 20), day = site.front.day, pool = frontPool(Object.values(site.stores), day, weekend), good: string[] = [];
console.log(`- ${day} 후보 ${pool.length}곳, 오늘은 ${turnOf(day) + 1}번째`);
for (const s of pool) {
  if (good.length > turnOf(day) + many) break;
  const here: [number, number] = [s.place!.lng, s.place!.lat], z = hitsAt(here, s.zones, MAP_RADIUS).find(h => h.k === s.door.kind && ONE_MINUTE.includes(h.k)), r = z ? await standable(here, z) : null;
  console.log(`  ${!r ? '모름' : r.ok ? `○ ${good.length - turnOf(day)}일 뒤` : '×'} ${s.name} ${s.door.amount}만 원 AI ${s.ai}곳 ${s.m4}번${r ? ` 가게에서 ${r.gap.toFixed(0)}m 시설에서 ${r.off.toFixed(1)}m${r.roof ? ' 건물 위' : ''}` : ''}`);
  if (!r || r.ok) good.push(s.slug);
}
writeFileSync('raw/front-days.txt', good.slice(Math.max(0, turnOf(day))).slice(0, many).join(','));
