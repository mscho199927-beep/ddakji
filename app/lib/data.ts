// 빌드 때만 도는 코드. tools/bake-ai.ts 가 구운 자료를 읽어 정적 페이지를 만든다.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Scene, SiteData } from './site';

let cache: SiteData | null = null;

export function site(): SiteData {
  if (cache) return cache;
  const path = [join(process.cwd(), 'raw', 'site', 'pages.json'), join(process.cwd(), '..', 'raw', 'site', 'pages.json')].find(existsSync);
  if (!path) throw new Error('raw/site/pages.json 이 없다. npm run genrank:match 와 npm run genrank:bake 를 먼저 돌린다.');
  cache = JSON.parse(readFileSync(path, 'utf8')) as SiteData;
  return cache;
}

// 첫 화면 지도의 밑그림. 길 자료를 받지 못한 날에는 없다
export function scene(slug: string): Scene | null {
  const path = [join(process.cwd(), 'raw', 'site', 'scene.json'), join(process.cwd(), '..', 'raw', 'site', 'scene.json')].find(existsSync), s = path ? (JSON.parse(readFileSync(path, 'utf8')) as Scene) : null;
  return s?.slug === slug ? s : null;
}

// 주소에 한글이 들어간다. 빌드 때 params 가 어떤 꼴로 오든 원래 slug 로 돌린다.
export function plainSlug(raw: string) {
  try { return decodeURIComponent(raw); } catch { return raw; }
}
