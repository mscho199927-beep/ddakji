// 묶음 파일 읽기. 색인에서 조각의 자리를 찾아 그 범위만 받고(Range), 눌러 둔 것을 푼다.
// 방문자의 브라우저는 이 사이트의 파일만 받는다. 검색어도 밖으로 나가지 않는다.
import { LINE_PIECE, lineCellsAround, unpackCell, type CurbLine, type LineCell } from './curb';
import { cellsAround, meters, type LngLat } from './geo';
import { unpack } from './judge';
import { dataUrl, packUrl } from './links';
import type { GridCell, PackIndex } from './types';

export async function readChunk<T>(pack: string, offset: number, length: number): Promise<T> {
  const ctrl = new AbortController();
  const res = await fetch(pack, { headers: { Range: `bytes=${offset}-${offset + length - 1}` }, signal: ctrl.signal });
  if (res.status !== 206) { ctrl.abort(); throw new Error('range'); }   // 200이면 파일 전체가 오는 것이라 끊는다
  if (typeof DecompressionStream !== 'undefined') return new Response(res.body!.pipeThrough(new DecompressionStream('gzip'))).json();
  const { gunzipSync, strFromU8 } = await import('fflate');             // DecompressionStream이 없는 옛 브라우저
  return JSON.parse(strFromU8(gunzipSync(new Uint8Array(await res.arrayBuffer()))));
}

// 한 번 받은 것은 그 방문 동안 다시 받지 않는다
const memo = new Map<string, Promise<unknown>>();
function once<T>(key: string, load: () => Promise<T>): Promise<T> {
  let p = memo.get(key) as Promise<T> | undefined;
  if (!p) { p = load().catch(e => { memo.delete(key); throw e; }); memo.set(key, p); }
  return p;
}
async function retry<T>(fn: () => Promise<T>): Promise<T> { try { return await fn(); } catch { return fn(); } }   // 한 번 다시 해 본다

export const json = <T>(url: string) => once(url, () => retry(async () => { const r = await fetch(url); if (!r.ok) throw new Error(String(r.status)); return (await r.json()) as T; }));
export const siteJson = <T>(file: string) => json<T>(dataUrl(file));
export const packJson = <T>(file: string) => json<T>(packUrl(file));

export type Pack = { idx: PackIndex; at: Map<string, [number, number, number | undefined]> };
export const packIndex = (name: string) => once(`idx:${name}`, async () => {
  const idx = await packJson<PackIndex>(`${name}.idx.json`);
  return { idx, at: new Map(idx.map(r => [r[0], [r[1], r[2], r[3]]])) } as Pack;
});
// 열쇠로 조각 하나
export async function chunk<T>(name: string, key: string): Promise<T | undefined> {
  const p = await packIndex(name), e = p.at.get(key);
  if (!e) return undefined;
  return once(`${name}:${key}`, () => retry(() => readChunk<T>(packUrl(`${name}.pack`), e[0], e[1])));
}
// 차례로 조각 하나 (names.pack은 이름순이라 차례로 찾는다)
export async function chunkAt<T>(name: string, i: number): Promise<T> {
  const p = await packIndex(name), e = p.idx[i];
  return once(`${name}#${i}`, () => retry(() => readChunk<T>(packUrl(`${name}.pack`), e[1], e[2])));
}

// 점 둘레의 금지 구역과 주차장. 보통 한두 조각이다.
export async function gridAround(p: LngLat, radius: number) {
  const cells = await Promise.all(cellsAround(p, radius).map(k => chunk<GridCell>('grid', k)));
  return unpack(cells);
}

// 점 둘레의 황색선. 자료가 없는 지역이면 빈 목록이 온다. 묶음 파일을 받지 못해도 빈 목록으로 넘어간다(지도는 그대로 쓸 수 있다).
export async function linesAround(p: LngLat, radius: number): Promise<{ lines: CurbLine[]; asOf: string; src: string[] }> {
  try {
    const keys = lineCellsAround(p, radius);
    const cells = await Promise.all(keys.map(k => chunk<LineCell>('lines', k)));
    const lines = keys.flatMap((k, i) => unpackCell(k, cells[i])).filter(l => l.pts.some(q => meters(p, q) <= radius + LINE_PIECE));
    const asOf = cells.reduce((a, c) => (c?.asOf && (!a || c.asOf < a) ? c.asOf : a), '');
    return { lines, asOf, src: [...new Set(cells.flatMap(c => c?.src ?? []))] };
  } catch { return { lines: [], asOf: '', src: [] }; }
}
