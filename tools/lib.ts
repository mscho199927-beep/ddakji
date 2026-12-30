// 굽는 스크립트들이 함께 쓰는 것: 폴더 위치, 묶음 파일 쓰기와 읽기, CSV 읽기.
import { closeSync, mkdirSync, openSync, readFileSync, readSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import type { PackIndex } from '../app/lib/types';

export const ROOT = join(import.meta.dirname, '..');
export const DATA_TAG = process.env.DATA_TAG || '20260930';          // 묶음 파일의 판 = 상가정보 기준일
export const RAW = join(ROOT, 'raw');
export const BAKED_SITE = join(ROOT, 'app', 'public', 'data', DATA_TAG);   // 사이트에 싣는 묶음 파일
export const BAKED_BUILD = join(RAW, 'build', DATA_TAG);                    // 빌드 때만 쓰는 표 (주소 표 등)
export const SITE_DATA = join(ROOT, 'app', 'public', 'data');
export const WEEKS = join(ROOT, 'data', 'genrank');

export function writeJson(path: string, value: unknown) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(value));
}
export const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8'));

// 조각마다 JSON을 gzip으로 눌러 한 파일에 이어 붙이고, 색인에 [열쇠, 시작 위치, 길이]를 적는다.
export class PackWriter {
  private parts: Buffer[] = [];
  private off = 0;
  idx: PackIndex = [];
  sizes: number[] = [];
  add(key: string, value: unknown, count?: number) {
    const z = gzipSync(JSON.stringify(value), { level: 9 });
    this.idx.push(count === undefined ? [key, this.off, z.length] : [key, this.off, z.length, count]);
    this.parts.push(z); this.off += z.length; this.sizes.push(z.length);
  }
  save(base: string) {
    mkdirSync(dirname(base), { recursive: true });
    writeFileSync(base + '.pack', Buffer.concat(this.parts));
    writeFileSync(base + '.idx.json', JSON.stringify(this.idx));
    const s = [...this.sizes].sort((a, b) => a - b);
    return { bytes: this.off, chunks: s.length, median: s[s.length >> 1] ?? 0, max: s[s.length - 1] ?? 0 };
  }
}

export class PackReader {
  idx: PackIndex;
  private at = new Map<string, [number, number]>();
  private fd: number;
  constructor(base: string) {
    this.idx = readJson<PackIndex>(base + '.idx.json');
    for (const r of this.idx) this.at.set(r[0], [r[1], r[2]]);
    this.fd = openSync(base + '.pack', 'r');
  }
  has(key: string) { return this.at.has(key); }
  get<T>(key: string): T | undefined {
    const e = this.at.get(key);
    if (!e) return undefined;
    const buf = Buffer.alloc(e[1]);
    readSync(this.fd, buf, 0, e[1], e[0]);
    return JSON.parse(gunzipSync(buf).toString('utf8'));
  }
  close() { closeSync(this.fd); }
}

// 따옴표가 든 줄만 한 글자씩 읽는다. 대부분의 줄은 쉼표로 자르면 끝난다.
export function splitCsvLine(line: string): string[] {
  if (!line.includes('"')) return line.split(',');
  const out: string[] = [];
  let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

// 글 조각을 받아 줄 단위로 넘긴다. 따옴표 안에서 줄이 바뀐 칸은 다음 줄과 이어 붙인다.
export class CsvLines {
  private carry = '';
  constructor(private onRow: (row: string[]) => void) {}
  push(text: string) {
    const lines = (this.carry + text).split('\n');
    this.carry = lines.pop() ?? '';
    let held = '';
    for (let line of lines) {
      if (held) line = held + '\n' + line;
      if (((line.match(/"/g) ?? []).length & 1) === 1) { held = line; continue; }
      held = '';
      if (line.endsWith('\r')) line = line.slice(0, -1);
      if (line) this.onRow(splitCsvLine(line));
    }
    if (held) this.carry = held + '\n' + this.carry;
  }
  end() {
    const line = this.carry.replace(/\r$/, '');
    this.carry = '';
    if (line) this.onRow(splitCsvLine(line));
  }
}

// 작은 CSV 파일 하나를 통째로 읽는다. 머리글 이름으로 칸을 찾는다.
export function readCsv(path: string, encoding = 'utf-8'): { head: Record<string, number>; rows: string[][] } {
  const text = new TextDecoder(encoding).decode(readFileSync(path)).replace(/^\uFEFF/, '');
  const all: string[][] = [];
  const p = new CsvLines(r => all.push(r));
  p.push(text); p.end();
  const header = all.shift() ?? [];
  const head: Record<string, number> = {};
  header.forEach((n, i) => { head[n.trim()] = i; });
  return { head, rows: all.filter(r => r.length === header.length) };
}

export const r5 = (v: number) => Math.round(v * 1e5) / 1e5;           // 소수 다섯 자리(1m쯤)
export const inKorea = (lng: number, lat: number) => lng > 124 && lng < 132 && lat > 33 && lat < 39;
export const fmt = (n: number) => n.toLocaleString('en-US');
export const mb = (n: number) => (n / 1e6).toFixed(1) + 'MB';
export const kb = (n: number) => (n / 1024).toFixed(1) + 'KB';

// 명령줄에서 --이름 값 꼴의 인자를 읽는다
export function arg(name: string, fallback?: string): string | undefined {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 ? process.argv[i + 1] : fallback;
}
