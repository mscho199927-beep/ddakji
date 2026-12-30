// GenRank.com이 측정하는 지역을 시도마다 묶는다. 첫 화면과 지역 목록이 함께 쓴다.
import { shortSido } from './regions';
import type { RegionPage } from './site';

export type RegionGroup = { key: string; whole?: { slug: string; stores: number }; parts: { slug: string; name: string; stores: number }[] };
const ORDER = ['서울', '경기', '인천', '부산', '대구', '대전', '광주', '울산', '세종', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주'];

export function regionGroups(regions: RegionPage[]): RegionGroup[] {
  const groups = new Map<string, RegionGroup>();
  for (const r of regions) {
    const key = shortSido(r.parent ?? r.name), g = groups.get(key) ?? { key, parts: [] };
    if (r.parent) g.parts.push({ slug: r.slug, name: r.name, stores: r.stores }); else g.whole = { slug: r.slug, stores: r.stores };
    groups.set(key, g);
  }
  const at = (k: string) => { const i = ORDER.indexOf(k); return i < 0 ? ORDER.length : i; };
  for (const g of groups.values()) g.parts.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  return [...groups.values()].sort((a, b) => at(a.key) - at(b.key) || a.key.localeCompare(b.key, 'ko'));
}
// 지역의 이름을 시도와 함께. "서울 강남구", "부산광역시"
export const fullRegion = (r: { name: string; parent: string | null }) => (r.parent ? `${shortSido(r.parent, r.name)} ${r.name}` : r.name.replace(/(특별자치시|특별자치도|광역시|특별시)$/, ''));
