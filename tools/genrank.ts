// GenRank.com API를 한도에 맞춰 부르고, 응답에서 화면에 쓰는 것만 추린다.
// 키는 Authorization 머리글에만 넣는다. 어디에도 적지 않는다.
// 한도: 요청 하나가 분당 1회. /questions/results 는 돌려준 질문 하나마다 하루·한 달 한도를 1씩 쓴다.
import { norm } from '../app/lib/text';
import type { WeekQ, WeekStore } from '../app/lib/types';

const BASE = process.env.GENRANK_BASE || 'https://www.genrank.com/api/v2';
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

export class GenRank {
  calls = 0;
  perMin = 10;
  day: number | null = null; dayLimit: number | null = null;
  month: number | null = null; monthLimit: number | null = null;
  private last = 0;
  constructor(private key: string, private log: (s: string) => void = console.log) {}

  private note(h: Headers) {
    const n = (name: string) => { const v = h.get(name); return v !== null && /^\d+$/.test(v) ? +v : null; };
    this.perMin = n('x-ratelimit-limit') ?? this.perMin;
    this.dayLimit = n('x-quota-limit') ?? this.dayLimit; this.day = n('x-quota-remaining') ?? this.day;
    this.monthLimit = n('x-quota-month-limit') ?? this.monthLimit; this.month = n('x-quota-month-remaining') ?? this.month;
  }

  // 지금 더 써도 되는 하루·한 달 한도. 다른 일에 쓸 몫을 남긴다.
  room(): number {
    const known = [this.day, this.month].filter((v): v is number => v !== null);
    const left = known.length ? Math.min(...known) : 100 - this.calls;    // 머리글이 없으면 일반 키라고 보고 센다
    return left - ((this.dayLimit ?? 100) <= 100 ? 10 : 50);
  }
  limits() { return `분당 ${this.perMin}, 하루 ${this.dayLimit} (남은 ${this.day}), 한 달 ${this.monthLimit} (남은 ${this.month})`; }

  async get<T>(path: string, query: Record<string, string | number> = {}): Promise<T | null> {
    const url = `${BASE}${path}?${new URLSearchParams({ ...Object.fromEntries(Object.entries(query).map(([k, v]) => [k, String(v)])), language: 'ko' })}`;
    for (let attempt = 1; attempt <= 3; attempt++) {
      const wait = this.last + 60000 / Math.max(1, this.perMin) + 600 - Date.now();
      if (wait > 0) await sleep(wait);
      this.last = Date.now(); this.calls++;
      try {
        const res = await fetch(url, { headers: { Authorization: `Bearer ${this.key}`, Accept: 'application/json', 'User-Agent': 'ddakji (+https://github.com/mscho199927-beep/ddakji)' }, signal: AbortSignal.timeout(120000) });
        this.note(res.headers);
        if (res.ok) return (await res.json()) as T;
        const body = (await res.json().catch(() => ({}))) as { code?: string; error?: string; retry_after_seconds?: number };
        if (res.status === 429 && body.code === 'RATE_LIMITED' && attempt < 3) { await sleep((Math.min(Math.max(body.retry_after_seconds ?? 30, 1), 70) + 1) * 1000); continue; }
        if (res.status >= 500 && attempt < 3) { await sleep(20000 * attempt); continue; }
        this.log(`${path}: HTTP ${res.status} ${body.code ?? ''} ${String(body.error ?? '').slice(0, 100)}`);
        return null;
      } catch (e) {
        if (attempt < 3) { await sleep(15000 * attempt); continue; }
        this.log(`${path}: 받지 못함 (${(e as Error).name})`);
        return null;
      }
    }
    return null;
  }
}

// ---- 응답의 모양 (쓰는 항목만) ----
export type ApiRegion = { id: string; slug: string; level: string; parent_id: string | null; name_ko: string; aliases: string[]; leaves: { key: string; published: boolean }[] };
export type ApiRun = { week_start: string; status: string; questions_total: number; questions_completed: number };
export type ApiEntity = { id: string; slug: string; name: string; rank: number; role: string };
export type ApiResult = {
  question: { slug: string; text: string; region_id: string };
  week_start: string;
  models: { model_id: string; name: string; provider: string }[];
  responses: { model_id: string; measured_at: string; response_text: string | null; entities: ApiEntity[]; citations: { url: string; domain: string; title: string }[]; status: string }[];
  cells_4w: { from_week: string; to_week: string; cells: { entity_id: string; trials: number; mentions: number }[] } | null;
};

export const PARK = /주차|발레|파킹/;
export const BAN = /주정차|과태료|단속|불법 ?주차|견인/;
// 답에 적힌 주소. 도로명 주소("원도안로207번길 16-61")와 지번 주소("방동 19-11")
export const ROAD = /([가-힣A-Za-z0-9·]+(?:로|길)(?:\s?\d+(?:번길|번안길|가길|길))?)\s(\d+)(?:-(\d+))?/;
export const JIBUN = /([가-힣]+[0-9]*(?:동|리|가))\s(\d+)(?:-(\d+))?/;

// 마크다운 꾸밈과 링크 주소를 떼고 한 줄로
function plain(s: string) {
  return s.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{FE0F}\u{200D}]/gu, ' ').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/https?:\/\/\S+/g, '').replace(/\(\s*(?:[a-z0-9-]+\.)+[a-z]{2,}[^)]*\)/gi, '').replace(/[*_`#>|]+/g, ' ').replace(/\[\d+(?:,\s*\d+)*\]/g, '').replace(/^\s*[-•·]\s*/, '').replace(/\s+/g, ' ').trim();
}
// 이름이 든 자리를 가운데 두고 120자 안으로 자른다
function clip(line: string, name: string, max = 120) {
  const t = plain(line);
  if (t.length <= max) return t;
  const i = Math.max(0, t.indexOf(name));
  const start = Math.max(0, Math.min(i - 16, t.length - max));
  return (start > 0 ? '…' : '') + t.slice(start, start + max - 2).trim() + '…';
}

// 답 원문에서 그 가게를 말한 줄, 그 뒤에 이어지는 문단, 이름 바로 뒤의 주소를 찾는다
function mentions(text: string, name: string, otherNames: string[]) {
  const lines = text.split('\n');
  const at = lines.findIndex(l => l.includes(name));
  if (at < 0) return null;
  const block: string[] = [lines[at]];
  for (let i = at + 1; i < lines.length && block.join('\n').length < 700; i++) {
    const l = lines[i];
    if (/^#{1,6}\s/.test(l) || otherNames.some(n => l.includes(n))) break;
    block.push(l);
  }
  const say = clip(lines[at], name);
  const park: string[] = [];
  for (const sentence of block.join('\n').split(/(?<=[.!?。])\s+|\n+/)) {
    if (PARK.test(sentence)) { const s = clip(sentence, '주차'); if (s && !park.includes(s)) park.push(s); }
  }
  // 주소는 이름 바로 뒤, 같은 줄의 110자 안에서만 찾는다. 다음 가게의 주소를 잘못 붙이지 않으려는 것이다.
  const tail = lines[at].slice(lines[at].indexOf(name) + name.length, lines[at].indexOf(name) + name.length + 110);
  const m = ROAD.exec(tail) ?? JIBUN.exec(tail);
  let addr: string | undefined;
  if (m) {
    const before = tail.slice(Math.max(0, m.index - 12), m.index).match(/([가-힣]+[시군구])\s*$/);   // 앞에 붙은 구 이름
    addr = ((before ? before[1] + ' ' : '') + m[0]).trim();
  }
  return { say, park: park.slice(0, 2), addr };
}

// 측정 시각은 UTC로 온다. 한국 날짜로 바꾼다
function kstDate(iso: string | null | undefined) {
  const t = Date.parse(iso ?? '');
  return Number.isFinite(t) ? new Date(t + 9 * 3600 * 1000).toISOString().slice(0, 10) : '';
}

function naverUrl(u: string): string | undefined {
  const m = /^https:\/\/(?:map\.naver\.com\/p\/entry\/place|m\.place\.naver\.com\/(?:place|restaurant|cafe))\/(\d+)/.exec(u);
  return m ? `https://map.naver.com/p/entry/place/${m[1]}` : undefined;
}

export function derive(r: ApiResult, regionSlug: string): WeekQ {
  const slug = r.question.slug, leaf = slug.split('--')[0];
  const stores = new Map<string, WeekStore>();
  const allNames = [...new Set(r.responses.flatMap(x => x.entities.map(e => e.name)))];
  const four = new Map<string, [number, number]>();
  for (const c of r.cells_4w?.cells ?? []) { const v = four.get(c.entity_id) ?? [0, 0]; v[0] += c.mentions; v[1] += c.trials; four.set(c.entity_id, v); }
  for (const res of r.responses) {
    const text = res.response_text ?? '';
    const cited = new Map<string, string>();
    for (const c of res.citations ?? []) { const u = naverUrl(c.url); if (u && c.title) cited.set(norm(c.title), u); }
    for (const e of res.entities ?? []) {
      let s = stores.get(e.id);
      if (!s) { const f = four.get(e.id) ?? [0, 0]; stores.set(e.id, s = { id: e.id, slug: e.slug, name: e.name, by: [], m4: f[0], t4: f[1] }); }
      const m = mentions(text, e.name, allNames.filter(n => n !== e.name && !e.name.includes(n) && !n.includes(e.name)));
      s.by.push({ model: res.model_id, rank: e.rank, say: m?.say ?? '' });
      if (m?.park.length) s.park = [...new Set([...(s.park ?? []), ...m.park])].slice(0, 3);
      if (m?.addr && !s.addr) s.addr = m.addr;
      const nv = cited.get(norm(e.name));
      if (nv && !s.naver) s.naver = nv;
    }
  }
  return {
    slug, text: r.question.text, week: r.week_start, region: regionSlug, leaf,
    from4: r.cells_4w?.from_week ?? r.week_start,
    models: r.models.map(m => ({ id: m.model_id, name: m.name })),
    answers: r.responses.map(x => ({ model: x.model_id, at: kstDate(x.measured_at), status: x.status, park: PARK.test(x.response_text ?? '') ? 1 : 0, ban: BAN.test(x.response_text ?? '') ? 1 : 0 })),
    stores: [...stores.values()].sort((a, b) => b.by.length - a.by.length || b.m4 - a.m4 || Math.min(...a.by.map(x => x.rank)) - Math.min(...b.by.map(x => x.rank))),
  };
}
