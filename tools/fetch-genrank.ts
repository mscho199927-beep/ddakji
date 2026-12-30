// 이번 주 지역 질문의 응답을 받아 data/genrank/{측정 주}/ 에 화면에 쓰는 것만 추려 저장한다.
//   - 이미 받은 질문은 다시 받지 않는다. 한도가 모자라면 받은 데까지 저장하고, 다음에 돌릴 때 이어서 받는다.
//   - 답 원문 전체는 저장하지 않는다. 가게를 말한 구절(120자 안)과 수만 남긴다.
// 쓰는 법: npm run genrank:fetch                       (GENRANK_API_KEY 가 있어야 한다)
//          npm run genrank:fetch -- --from-raw 폴더     (받아 둔 응답 파일로 같은 일을 한다. API를 부르지 않는다)
// 환경변수: LEAVES(받을 업종, 앞에 적은 것부터), MAX_QUESTIONS(한 번에 받을 질문 수의 위 한계)
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { WeekMeta } from '../app/lib/types';
import { type ApiRegion, type ApiResult, type ApiRun, GenRank, derive } from './genrank';
import { WEEKS, arg, readJson, writeJson } from './lib';

// 한도가 넉넉한 참가자 키로는 여섯 업종을 다 받고, 하루 100건인 일반 키로는 앞의 둘(맛집, 카페)을 이틀에 나눠 받는다.
const LEAVES = (process.env.LEAVES || 'places-dining,places-cafes,places-dining-korean,places-dining-western,places-dining-chinese,places-dining-japanese').split(',').map(s => s.trim()).filter(Boolean);
const MAXQ = +(process.env.MAX_QUESTIONS || 400);
const fromRaw = arg('from-raw');
const say = (s: string) => console.log('- ' + s);

type RegionsRes = { regions: ApiRegion[] };
type RunsRes = { runs: ApiRun[] };
type ResultsRes = { results: ApiResult[]; missing?: string[] };

const key = (process.env.GENRANK_API_KEY || '').trim();
if (!fromRaw && !key) { say('GENRANK_API_KEY 가 없어서 받지 않는다. 저장된 주별 자료로 빌드한다.'); process.exit(0); }
const api = new GenRank(key, say);

const runs = fromRaw ? readJson<RunsRes>(join(fromRaw, 'runs.json')) : await api.get<RunsRes>('/runs', { scope: 'regional', weeks: 4 });
const week = runs?.runs?.filter(r => r.status === 'completed').map(r => r.week_start).sort().pop();
if (!week) { say('끝난 측정 주를 찾지 못했다. 받지 않는다.'); process.exit(0); }
const dir = join(WEEKS, week);
const metaPath = join(dir, 'meta.json');
const before = existsSync(metaPath) ? readJson<WeekMeta>(metaPath) : null;
const have = new Set(existsSync(join(dir, 'q')) ? readdirSync(join(dir, 'q')).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)) : []);
if (before?.complete && LEAVES.every(l => before.leaves.includes(l))) { say(`${week} 주는 이미 다 받았다 (질문 ${before.questions}개). API를 ${api.calls}번 불렀다.`); process.exit(0); }

const reg = fromRaw ? readJson<RegionsRes>(join(fromRaw, 'regions.json')) : await api.get<RegionsRes>('/regions');
if (!reg) process.exit(1);
const byId = new Map(reg.regions.map(r => [r.id, r]));
const want: string[] = [];
for (const leaf of LEAVES) for (const r of reg.regions) if (r.leaves?.some(l => l.key === leaf)) want.push(`${leaf}--${r.slug}`);
const missing = want.filter(s => !have.has(s));
say(`측정 주 ${week}. 받을 질문 ${want.length}개 가운데 ${have.size}개는 이미 있다.` + (fromRaw ? '' : ` 한도: ${api.limits()}`));

const models = new Map<string, { id: string; name: string; provider: string }>(before?.models.map(m => [m.id, m]) ?? []);
let got = 0, skipped = 0;
function keep(results: ApiResult[]) {
  for (const r of results) {
    if (r.week_start !== week) { skipped++; continue; }          // 아직 이번 주에 측정되지 않은 질문
    const region = byId.get(r.question.region_id);
    writeJson(join(dir, 'q', `${r.question.slug}.json`), derive(r, region?.slug ?? r.question.slug.split('--')[1]));
    for (const m of r.models) models.set(m.model_id, { id: m.model_id, name: m.name, provider: m.provider });
    have.add(r.question.slug); got++;
  }
}

if (fromRaw) {
  const wanted = new Set(missing);
  for (const f of readdirSync(fromRaw).filter(n => /^results-\d+\.json$/.test(n)).sort()) keep(readJson<ResultsRes>(join(fromRaw, f)).results.filter(r => wanted.has(r.question.slug)));
} else {
  const todo = missing.slice(0, MAXQ);
  for (let i = 0; i < todo.length; ) {
    const size = Math.min(50, todo.length - i, api.room());
    if (size < 1) { say(`한도가 모자라 ${i}개에서 멈춘다. 다음에 이어서 받는다.`); break; }
    const res = await api.get<ResultsRes>('/questions/results', { slugs: todo.slice(i, i + size).join(',') });
    if (!res) break;
    keep(res.results ?? []);
    if (res.missing?.length) say(`없는 질문 ${res.missing.length}개: ${res.missing.slice(0, 3).join(', ')}`);
    i += size;
  }
}

const usedRegions = new Set([...have].map(s => s.split('--')[1]));
const meta: WeekMeta = {
  week, fetchedAt: new Date().toISOString(), complete: want.every(s => have.has(s)),
  leaves: LEAVES, questions: have.size, wanted: want.length,
  regions: reg.regions.filter(r => usedRegions.has(r.slug)).map(r => ({ slug: r.slug, name: r.name_ko, level: r.level, parent: r.parent_id ? byId.get(r.parent_id)?.name_ko : undefined, aliases: r.aliases ?? [] })),
  models: [...models.values()],
};
writeJson(metaPath, meta);
say(`이번에 ${got}개를 받아 ${have.size}/${want.length}개가 됐다.` + (skipped ? ` 이번 주 것이 아니라 건너뛴 질문 ${skipped}개.` : '') + (meta.complete ? ' 다 받았다.' : ' 아직 남았다.'));
if (!fromRaw) say(`API를 ${api.calls}번 불렀다. 한도: ${api.limits()}`);
