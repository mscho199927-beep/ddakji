// GenRank.com API를 부르는 곳은 이 파일 하나다. 화면에 나오는 가게, 추천 횟수, AI가 한 말은 모두 여기서 받아 저장한 응답이다.
//   GET /api/v2/runs               새 측정 주가 끝났나. 이미 받은 주면 여기서 그친다
//   GET /api/v2/regions            지역과 업종. 답을 받을 질문을 여기서 정한다
//   GET /api/v2/questions/results  질문마다 AI 6곳의 답. 50개씩 받아 data/genrank/{측정 주}/q/{질문}.json 에 저장한다
// 한도가 모자라면 받은 데까지 저장하고 다음에 이어서 받는다. 답 원문 전체는 저장하지 않고, 가게를 말한 구절(120자 안)과 수만 남긴다.
// 쓰는 법: npm run genrank:fetch  (GENRANK_API_KEY 가 없으면 아무것도 부르지 않고, 저장된 주로 빌드한다)
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { WeekMeta } from '../lib/types';
import { type ApiRegion, type ApiResult, type ApiRun, GenRank, derive } from './genrank';
import { WEEKS, readJson, writeJson } from './lib';

// 한도가 넉넉한 참가자 키로는 여섯 업종을 다 받고, 하루 100건인 일반 키로는 LEAVES를 앞의 둘(맛집, 카페)로 줄여 이틀에 나눠 받는다
const LEAVES = (process.env.LEAVES || 'places-dining,places-cafes,places-dining-korean,places-dining-western,places-dining-chinese,places-dining-japanese').split(',').map(s => s.trim()).filter(Boolean);
const MAXQ = +(process.env.MAX_QUESTIONS || 400);
const say = (s: string) => console.log('- ' + s);

const key = (process.env.GENRANK_API_KEY || '').trim();
if (!key) { say('GENRANK_API_KEY 가 없어서 받지 않는다. 저장된 주별 자료로 빌드한다.'); process.exit(0); }
const api = new GenRank(key, say);

// 1. 새 측정 주가 끝났나
const runs = await api.get<{ runs: ApiRun[] }>('/runs', { scope: 'regional', weeks: 4 });
const week = runs?.runs?.filter(r => r.status === 'completed').map(r => r.week_start).sort().pop();
if (!week) { say('끝난 측정 주를 찾지 못했다. 받지 않는다.'); process.exit(0); }
const dir = join(WEEKS, week), metaPath = join(dir, 'meta.json');
const before = existsSync(metaPath) ? readJson<WeekMeta>(metaPath) : null;
const have = new Set(existsSync(join(dir, 'q')) ? readdirSync(join(dir, 'q')).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)) : []);
if (before?.complete && LEAVES.every(l => before.leaves.includes(l))) { say(`${week} 주는 이미 다 받았다 (질문 ${before.questions}개). API를 ${api.calls}번 불렀다.`); process.exit(0); }

// 2. 지역마다, 업종마다 질문이 하나씩 있다
const reg = await api.get<{ regions: ApiRegion[] }>('/regions');
if (!reg) process.exit(1);
const byId = new Map(reg.regions.map(r => [r.id, r]));
const want = LEAVES.flatMap(leaf => reg.regions.filter(r => r.leaves?.some(l => l.key === leaf)).map(r => `${leaf}--${r.slug}`));
const todo = want.filter(s => !have.has(s)).slice(0, MAXQ);
say(`측정 주 ${week}. 받을 질문 ${want.length}개 가운데 ${have.size}개는 이미 있다. 한도: ${api.limits()}`);

// 3. 아직 안 받은 질문의 답을 받아, 화면에 쓰는 것만 추려(derive) 저장한다
const models = new Map<string, { id: string; name: string; provider: string }>(before?.models.map(m => [m.id, m]) ?? []);
let got = 0, skipped = 0;
for (let i = 0; i < todo.length; ) {
  const size = Math.min(50, todo.length - i, api.room());
  if (size < 1) { say(`한도가 모자라 ${i}개에서 멈춘다. 다음에 이어서 받는다.`); break; }
  const res = await api.get<{ results: ApiResult[]; missing?: string[] }>('/questions/results', { slugs: todo.slice(i, i + size).join(',') });
  if (!res) break;
  for (const r of res.results ?? []) {
    if (r.week_start !== week) { skipped++; continue; }          // 아직 이번 주에 측정되지 않은 질문
    writeJson(join(dir, 'q', `${r.question.slug}.json`), derive(r, byId.get(r.question.region_id)?.slug ?? r.question.slug.split('--')[1]));
    for (const m of r.models) models.set(m.model_id, { id: m.model_id, name: m.name, provider: m.provider });
    have.add(r.question.slug); got++;
  }
  if (res.missing?.length) say(`없는 질문 ${res.missing.length}개: ${res.missing.slice(0, 3).join(', ')}`);
  i += size;
}

// 4. 이 주에 무엇을 받았는지 적는다
const usedRegions = new Set([...have].map(s => s.split('--')[1]));
const meta: WeekMeta = {
  week, fetchedAt: new Date().toISOString(), complete: want.every(s => have.has(s)),
  leaves: LEAVES, questions: have.size, wanted: want.length,
  regions: reg.regions.filter(r => usedRegions.has(r.slug)).map(r => ({ slug: r.slug, name: r.name_ko, level: r.level, parent: r.parent_id ? byId.get(r.parent_id)?.name_ko : undefined, aliases: r.aliases ?? [] })),
  models: [...models.values()],
};
writeJson(metaPath, meta);
say(`이번에 ${got}개를 받아 ${have.size}/${want.length}개가 됐다.` + (skipped ? ` 이번 주 것이 아니라 건너뛴 질문 ${skipped}개.` : '') + (meta.complete ? ' 다 받았다.' : ' 아직 남았다.'));
say(`API를 ${api.calls}번 불렀다. 한도: ${api.limits()}`);
