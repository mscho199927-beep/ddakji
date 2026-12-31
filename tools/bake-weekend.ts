// 토요일과 공휴일에 여닫는 시간이 평일과 다른 주차장만 뽑아 data/lots-weekend.json 에 적는다.
// 묶음 파일(grid.pack)에는 평일 시간만 들어 있어서 따로 둔다. 원본이 바뀔 때(분기에 한 번) 다시 굽는다.
// 쓰는 법: npm run bake:weekend            (raw/parking.csv 를 읽는다)
import { join } from 'node:path';
import { weekendKey, type Weekend } from '../app/lib/when';
import { RAW, ROOT, fmt, inKorea, r5, readCsv, writeJson } from './lib';

const { head, rows } = readCsv(join(RAW, 'parking.csv'), 'utf-8'), out: Weekend = {};
for (const r of rows) {
  const lat = parseFloat(r[head['위도']]), lng = parseFloat(r[head['경도']]);
  if (!inKorea(lng, lat)) continue;
  const at = (k: string) => `${r[head[`${k}운영시작시각`]]}~${r[head[`${k}운영종료시각`]]}`;
  const week = at('평일'), sat = at('토요일'), hol = at('공휴일');
  if (sat !== week || hol !== week) out[weekendKey({ p: [r5(lng), r5(lat)], n: r[head['주차장명']] })] = [sat === week ? '' : sat, hol === week ? '' : hol];
}
writeJson(join(ROOT, 'data', 'lots-weekend.json'), out);
console.log(`주차장 ${fmt(rows.length)}곳 가운데 토요일이나 공휴일의 시간이 다른 곳 ${fmt(Object.keys(out).length)}곳`);
