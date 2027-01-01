// 첫 화면 지도의 밑그림을 굽는다. 오늘의 가게 둘레의 진짜 길과 건물로 그려 첫 HTML에 넣으므로, 지도를 받기 전에도 지도를 못 그리는 브라우저에서도 가게 앞 골목이 보인다.
//   길 자료를 받지 못하면 지난 그림을 지우고 넘어간다. 그날은 간단한 그림(MiniMap)이 나온다.
// 쓰는 법: npm run scene       (npm run genrank:bake 뒤에 돌린다)
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { lineCellsAround, unpackCell, type LineCell } from '../app/lib/curb';
import type { LngLat } from '../app/lib/geo';
import { doorOf } from '../app/lib/judge';
import type { SiteData } from '../app/lib/site';
import { BAKED_SITE, PackReader, RAW, kb, readJson, writeJson } from './lib';
import { drawScene } from './scene';
import { around } from './tiles';

const OUT = join(RAW, 'site', 'scene.json'), REACH = 110;                  // REACH: 가게에서 이만큼(m) 안을 그린다
const d = readJson<SiteData>(join(RAW, 'site', 'pages.json')), one = d.stores[d.front.slug]!;
rmSync(OUT, { force: true });
if (!one.place) { console.log('- 첫 화면의 밑그림: 가게 자리를 몰라 그리지 않는다'); process.exit(0); }
const center: LngLat = [one.place.lng, one.place.lat], pack = existsSync(join(BAKED_SITE, 'lines.idx.json')) ? new PackReader(join(BAKED_SITE, 'lines')) : null;
try {
  const layers = await around(center, 250, ['transportation', 'building', 'park', 'water']);
  const scene = drawScene({
    center, name: one.name, slug: one.slug, zones: one.zones, lots: one.lots, hit: doorOf(center, one.zones).hit, layers,
    lines: pack ? lineCellsAround(center, REACH).flatMap(k => unpackCell(k, pack.get<LineCell>(k))) : [],
  });
  if (!scene) console.log(`- 첫 화면의 밑그림: ${one.name} 앞 길가에 차가 설 자리가 없어 그리지 않는다`);
  else { writeJson(OUT, scene); console.log(`- 첫 화면의 밑그림: ${one.name}, 길 ${layers.transportation.length}줄과 건물 ${layers.building.length}채 (${kb(JSON.stringify(scene).length)})`); }
} catch (e) { console.log(`- 첫 화면의 밑그림: 길 자료를 받지 못해 간단한 그림을 쓴다 (${e instanceof Error ? e.message : e})`); }
