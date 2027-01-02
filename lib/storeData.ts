// 가게 화면에 넘기는 자료를 만든다. 정적 페이지는 빌드 때, /s/ 는 브라우저에서 같은 모양으로 만든다.
import type { StoreData } from '@/components/StoreView';
import { withBan } from './ai';
import { meters, type LngLat } from './geo';
import { shopPath, storePath } from './links';
import { siteJson, packJson } from './pack';
import type { StoreLine, StorePage } from './site';
import { F_ADDR, F_BIG, F_CANDS, F_DASH, F_DOOR, F_PAGE, F_SOLID, F_ZONE, KINDS, LEAF_NAME, type AiIndex, type AiRow, type Regions, type WeekQ } from './types';

export function fromPage(s: StorePage, models: { id: string; name: string }[], shopsAsOf: string): StoreData {
  return {
    key: s.slug, name: s.name, path: storePath(s),
    sub: [LEAF_NAME[s.leaf] ?? '', s.where || s.region.name].filter(Boolean).join(' · '),
    center: s.place ? [s.place.lng, s.place.lat] : null, how: s.place?.how ?? null, big: !!s.place?.big,
    zones: s.zones, lots: s.lots, cover: s.place ? s.cover : null, asOf: s.asOf, shopsAsOf, cands: s.cands ?? [], curb: s.door.curb ?? 0, curbWhen: s.door.when,
    ai: { slug: s.slug, ai: s.ai, total: s.total, m4: s.m4, t4: s.t4, week: s.week, from4: s.from4, qs: s.qs, naver: s.naver, mates: s.mates, models },
  };
}

export function lineOf(row: AiRow): StoreLine {
  const [slug, name, , , ai, m4, door, kind, lng, , flags, min, fee] = row;
  return { slug, name, ai, m4, door, kind: KINDS[kind] ?? null, page: !!(flags & F_PAGE), where: '', pos: lng === null ? null : flags & F_DOOR ? 'door' : 'building', cands: !!(flags & F_CANDS), park: false, ...(lng === null ? {} : { lot: min ? [min, fee ?? null] as [number, number | null] : null }),
    ...(door === 0 && flags & F_SOLID ? { curb: 2 as const } : door === 0 && flags & F_ZONE ? { curb: 3 as const } : door === 0 && flags & F_DASH ? { curb: 1 as const } : {}) };
}

// /s/?e={slug}: 정적 페이지가 없는 AI 추천 가게. 목록과 그 질문의 자료를 받아 같은 화면을 그린다.
export async function loadAiStore(slug: string): Promise<StoreData | null> {
  const index = await siteJson<AiIndex>('ai-index.json');
  const row = index.stores.find(r => r[0] === slug);
  if (!row) return null;
  const [, name, r, l, ai, m4, , , lng, lat, flags] = row;
  const region = index.regions[r], leaf = index.leaves[l];
  const qslug = `${leaf[0]}--${region[0]}`;
  const q = await siteJson<WeekQ>(`q/${encodeURIComponent(qslug)}.json`).catch(() => null);
  const me = q?.stores.find(s => s.slug === slug);
  const rows = new Map(index.stores.map(x => [x[0], x]));
  const mates = (q?.stores ?? []).filter(s => s.slug !== slug).map(s => rows.get(s.slug)).filter((x): x is AiRow => !!x && x[6] !== null).sort((a, b) => a[6]! - b[6]! || b[4] - a[4]).slice(0, 3).map(lineOf);
  const regionsJson = await packJson<Regions>('regions.json').catch(() => null);
  return {
    key: slug, name, path: storePath({ slug, page: !!(flags & F_PAGE) }),
    sub: [leaf[1], region[1]].join(' · '),
    center: lng !== null && lat !== null ? [lng, lat] : null, how: lng === null ? null : flags & F_DOOR ? 'door' : flags & F_ADDR ? 'addr' : 'name', big: !!(flags & F_BIG),
    zones: [], lots: [], cover: null, asOf: {}, shopsAsOf: regionsJson?.asOf ?? '', cands: lng === null ? me?.cands ?? [] : [],
    ai: { slug, ai, total: index.models, m4, t4: me?.t4 ?? 0, week: index.week, from4: q?.from4 ?? index.week, naver: me?.naver, mates, models: q?.models ?? [],
      qs: me && q ? [{ slug: q.slug, text: q.text, leaf: q.leaf, by: withBan(q, me.by), park: me.park ?? [] }] : [] },
  };
}

// /s/?n=이름&x=경도&y=위도&g=시군구: 그 밖의 가게, 지도에서 직접 고른 자리
export async function loadShop(q: URLSearchParams): Promise<StoreData | null> {
  const name = q.get('n') || '고른 자리', lng = parseFloat(q.get('x') ?? ''), lat = parseFloat(q.get('y') ?? '');
  if (!Number.isFinite(lng) || !Number.isFinite(lat) || lng < 124 || lng > 132 || lat < 33 || lat > 39) return null;
  const here: LngLat = [lng, lat];
  const [index, regions] = await Promise.all([siteJson<AiIndex>('ai-index.json').catch(() => null), packJson<Regions>('regions.json').catch(() => null)]);
  const g = Number(q.get('g'));
  const where = regions?.sido.flatMap(s => s.sgg.filter(x => x.code === g).map(x => `${s.name} ${x.name}`))[0] ?? '';
  // 근처 AI 추천: 1km 안에서 가까운 순으로 셋
  const near = (index?.stores ?? []).filter(r => r[8] !== null).map(r => ({ r, d: meters(here, [r[8]!, r[9]!]) })).filter(x => x.d <= 1000 && x.d > 5).sort((a, b) => a.d - b.d).slice(0, 3).map(x => lineOf(x.r));
  return {
    key: `${name}@${lng},${lat}`, name, path: shopPath(name, lng, lat, g || undefined) + (q.get('p') ? '&p=1' : '') + (q.get('c') ? `&c=${encodeURIComponent(q.get('c')!)}` : '') + (q.get('b') ? '&b=1' : ''),
    sub: [q.get('c'), where, q.get('d')].filter(Boolean).join(' · '),
    center: here, how: q.get('p') ? 'pick' : 'shop', big: q.get('b') === '1',
    zones: [], lots: [], cover: null, asOf: {}, shopsAsOf: regions?.asOf ?? '', cands: [], ai: null, near,
  };
}

// 저장해 둔 가게의 주소(/e/…/, /s/?e=…, /s/?n=…)로 그 가게의 자료를 만든다
export async function loadPath(path: string): Promise<StoreData | null> {
  const u = new URL(path, 'http://local'), slug = u.pathname.startsWith('/e/') ? decodeURIComponent(u.pathname.split('/')[2] ?? '') : u.searchParams.get('e');
  return slug ? loadAiStore(slug) : loadShop(u.searchParams);
}
