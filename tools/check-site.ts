// 빌드 결과물(out)을 올리기 전에 검사한다. 하나라도 어긋나면 실패해서 올라가지 않는다.
//   파일 수와 크기가 예산 안인가 · 키 꼴의 글자가 없는가 · 페이지마다 출처 줄과 원본 링크가 있는가
//   건물 기준인 가게 화면에 "문 앞"이라는 말이 없는가 · 묶음 파일과 색인이 다 있는가 · 폴더로 나온 조각 파일이 없는가
//   정식 주소(canonical)가 그 페이지 자신의 주소인가
// 쓰는 법: npm run check:site
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SAY } from '../lib/load';
import type { Hoods, SiteData } from '../lib/site';
import { DATA_TAG, RAW, ROOT, fmt, mb, readJson } from './lib';

const OUT = join(ROOT, 'out');
const MAX_FILES = 21000, MAX_BYTES = 450e6;                 // 직접 올려 본 범위: 21,117개, 413MB
const KEY = /grk_[A-Za-z0-9_-]{12,}/;
const bad: string[] = [];
const fail = (s: string) => { bad.push(s); };

let files = 0, bytes = 0;
const all: string[] = [];
(function walk(dir: string) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name), st = statSync(p);
    if (st.isDirectory()) { if (name.startsWith('__next.')) fail(`폴더로 나온 조각 파일: ${p.slice(OUT.length)} (윈도우에서 만든 결과물이다)`); walk(p); }
    else { files++; bytes += st.size; all.push(p); }
  }
})(OUT);
if (files > MAX_FILES) fail(`파일이 ${fmt(files)}개다. 예산은 ${fmt(MAX_FILES)}개`);
if (bytes > MAX_BYTES) fail(`크기가 ${mb(bytes)}다. 예산은 ${mb(MAX_BYTES)}`);

// 키 누출: 결과물의 글 파일과 저장소의 소스
const texty = /\.(html|js|json|txt|css|xml|svg|ts|tsx|mjs|md|yml|py)$/;
const scan = (p: string) => { if (texty.test(p) && statSync(p).size < 5e6 && KEY.test(readFileSync(p, 'utf8'))) fail(`키 꼴의 글자가 있다: ${p.slice(ROOT.length)}`); };
all.forEach(scan);
(function walkSrc(dir: string) {
  for (const name of readdirSync(dir)) {
    if (['node_modules', '.git', 'raw', 'out', '.next'].includes(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walkSrc(p); else scan(p);
  }
})(ROOT);

// 묶음 파일
for (const f of ['names.pack', 'names.idx.json', 'shops.pack', 'shops.idx.json', 'grid.pack', 'grid.idx.json', 'regions.json', 'dongs.json', 'cats.json', 'cover.json', 'meta.json'])
  if (!existsSync(join(OUT, 'data', DATA_TAG, f))) fail(`묶음 파일이 없다: data/${DATA_TAG}/${f}`);
for (const name of ['names', 'shops', 'grid', 'lines']) {          // lines(길가의 황색선)는 원본이 있을 때만 구워진다. 있으면 크기를 본다
  const pack = join(OUT, 'data', DATA_TAG, `${name}.pack`), idxPath = join(OUT, 'data', DATA_TAG, `${name}.idx.json`);
  if (!existsSync(pack) || !existsSync(idxPath)) continue;
  const idx = readJson<[string, number, number][]>(idxPath), last = idx[idx.length - 1];
  if (last[1] + last[2] !== statSync(pack).size) fail(`${name}.pack 의 크기가 색인과 다르다`);
}
if (existsSync(join(OUT, 'data', DATA_TAG, 'meta.json')) && readJson<{ tag: string }>(join(OUT, 'data', DATA_TAG, 'meta.json')).tag !== DATA_TAG) fail('묶음 파일의 판이 DATA_TAG와 다르다');

// 모든 쪽에 제목, 설명, 공유 그림이 있는가
const heads = all.filter(p => p.endsWith('.html'));
for (const p of heads) {
  const h = readFileSync(p, 'utf8'), head = h.slice(0, h.indexOf('</head>')), none = Object.entries({ '제목': /<title>[^<]{4,}<\/title>/, '설명': /<meta name="description" content="[^"]{20,}"/, '공유 그림': /<meta property="og:image" content="[^"]+"/ }).filter(([, r]) => !r.test(head)).map(([k]) => k);
  if (none.length) fail(`${none.join(', ')}이 없는 쪽: ${p.slice(OUT.length)}`);
}

// 출처 줄과 원본 링크, 위치의 기준
const site = readJson<SiteData>(join(RAW, 'site', 'pages.json'));
const html = (path: string) => { const p = join(OUT, path, 'index.html'); return existsSync(p) ? readFileSync(p, 'utf8') : ''; };
const text = (h: string) => h.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ');
let checked = 0, links = 0;
const BASE_PATH = process.env.BASE_PATH || '';
// 정식 주소(canonical)는 그 페이지 자신의 주소여야 한다. 주소가 겹쳐 적히는 실수를 잡는다.
function canonical(h: string, path: string) {
  const m = /<link rel="canonical" href="([^"]+)"/.exec(h);
  if (!m) return fail(`정식 주소(canonical)가 없다: /${path}`);
  const want = `${BASE_PATH}/${path ? path + '/' : ''}`;
  let got = m[1];
  try { got = decodeURIComponent(new URL(m[1], 'http://local').pathname); } catch { /* 그대로 견준다 */ }      // 내 컴퓨터에서 빌드하면 주소가 '/e/…/' 꼴로만 적힌다
  if (got !== want) fail(`정식 주소가 다르다: ${got} (바라는 값 ${want})`);
}
// 공유 그림(og:image)이 있고 그 파일이 결과물에 들어 있는가
function picture(h: string, path: string) {
  const m = /<meta property="og:image" content="([^"]+)"/.exec(h);
  if (!m) return fail(`공유 그림이 없다: /${path}`);
  const file = decodeURIComponent(m[1].replace(/&amp;/g, '&').split('/og/')[1] ?? '');
  if (!file || !existsSync(join(OUT, 'og', file))) fail(`공유 그림 파일이 없다: ${m[1]} (/${path})`);
}
function source(path: string, min: number) {
  const h = html(path);
  if (!h) return fail(`페이지가 없다: ${path}`);
  const n = (h.match(/href="https:\/\/www\.genrank\.com\//g) ?? []).length;
  if (!/출처\s*<a[^>]*>GenRank\.com(?:<i class="sr">[^<]*<\/i>)?<\/a>/.test(h) || n < min) fail(`출처 줄이나 원본 링크가 모자라다(${n}개): ${path}`);
  if (!/\d{4}-\d{2}-\d{2}<\/time>\s*(<!-- -->)?\s*측정/.test(h)) fail(`측정일이 없다: ${path}`);
  canonical(h, path);
  picture(h, path);
  checked++; links += n;
  return h;
}
// 첫 화면: 자바스크립트가 돌기 전의 HTML에 답과 근거가 다 들어 있는가. 검색엔진과 글로만 읽는 사람이 보는 것이 이 HTML이다.
const home = source('', 20) ?? '', homeText = text(home.replace(/<style[\s\S]*?<\/style>/g, '')).replace(/\s+/g, ' ').trim(), front = site.front, one = site.stores[front.slug];
const need = (ok: boolean, what: string) => { if (!ok) fail(`첫 화면 HTML에 ${what}`); };
const gen = (kind: string) => (home.match(new RegExp(`href="https://www\\.genrank\\.com/ko-kr/${kind}/`, 'g')) ?? []).length;
need(homeText.length >= 2500, `글자가 ${homeText.length}자뿐이다(2,500자 이상)`);
need(gen('e') >= 8 && gen('q') >= 6 && gen('c') >= 1, `GenRank.com 원본 링크가 모자라다(가게 ${gen('e')}, 질문 ${gen('q')}, 지역 순위 ${gen('c')})`);
need(homeText.includes(one.name) && homeText.includes(`${one.door.amount} 만 원`), '오늘의 가게 이름과 금액이 다 있지는 않다');
need(!home.includes('aria-label="넘긴 딱지"'), '넘기기 전인데 딱지 뒷면이 들어 있다');
need([...home.matchAll(/<dl[^>]*>([\s\S]*?)<\/dl>/g)].every(([, x]) => (x!.match(/<div/g) ?? []).length === (x!.match(/<dt/g) ?? []).length && !/<(?:svg|p)\b/.test(x!)), '이름과 값의 목록(dl)에 다른 것이 섞여 있다');      // 화면을 소리로 읽는 프로그램이 짝을 놓친다
for (const [what, re] of [['캘린더 링크', /href="https:\/\/calendar\.google\.com\//], ['보내기 링크', /sent=1/], ['딱지를 넘기는 단추', /딱지 넘기기/], ['점선에 찍힌 절취선', /절취선/], ['넘기면 나오는 것', /넘기면 걸어서 \d+분 거리 주차장과 길찾기가 나와요/], ['내 가게로 바꾸는 말', /갈 가게로 바꾸기<\/a>/], ['무엇을 하는 곳인지 한마디', /맛집 앞 과태료를 AI에게<\/span><\/p>/], ['다시 여는 까닭', /약속에 담으면 전날 저녁 8시에 알려 드려요[\s\S]*우리 동네 딱지가 날마다 새로 붙어요/], ['받는 이', /받는 이<\/span> <b>(?:GPT|Gemini|Claude)/], ['그 말을 안 한 AI 앞으로 끊었다는 말', /그 말은 쏙 뺀 AI \d+곳 앞으로 끊었어요/], ['취소한 딱지 수', /취소한 딱지는 없어요|[\d,]+장을 취소했어요/], ['보내기 단추 둘', /친구에게 보내기<\/a>[\s\S]*AI에게 사과받기<\/button>/], ['딱지를 받은 AI의 답', /그 말은 철회합니다/], ['이번 주 딱지 값', /많게는[\s\S]{0,40}만 원/]] as [string, RegExp][]) need(re.test(home), `${what}가 없다`);
const rules = /<style[^>]*>[^<]*폭마다 바뀌는 배치[\s\S]*?@media \(max-width: 359px\)/.exec(home);
need(!!rules && rules.index < 1500 && rules.index < home.indexOf('<body'), '휴대폰 규칙(app/globals.css)이 맨 앞(head)에 없다');
if (existsSync(join(RAW, 'site', 'scene.json'))) need(home.includes('<use href="#first-map"') && home.includes('<g id="first-map"><path'), '진짜 길로 그린 밑그림이 없다');
for (const say of [SAY.mapSlow, SAY.mapFail, SAY.again, SAY.stale(site.week)]) need(homeText.replace(/\u00a0/g, ' ').includes(say.replace(/\u00a0/g, ' ')), `안 될 때의 말이 없다: ${say}`);
const findPage = readFileSync(join(OUT, 'search', 'index.html'), 'utf8');
for (const say of [SAY.nearDenied, SAY.nearFail]) if (!findPage.includes(say)) fail(`찾기 화면에 안 될 때의 말이 없다: ${say}`);
source('search', 1);
for (const r of site.regions) source(`r/${r.slug}`, 1);
for (const q of Object.keys(site.qs)) source(`q/${q}`, 2);
for (const [slug, s] of Object.entries(site.stores)) {
  const h = source(`e/${slug}`, 3);
  if (h && s.place && s.place.how !== 'door' && /(^|\s)문 앞(에|\s|$)/.test(text(h).replace(/문 앞을 아직/g, ''))) fail(`건물 기준인 가게인데 "문 앞"이라고 썼다: e/${slug}`);
  if (h && s.place?.big && !h.includes('큰 건물이에요')) fail(`큰 건물인데 문 자리 안내가 없다: e/${slug}`);
}
for (const p of ['method', 'search', 'pick', 'saved', 's', 'r']) { const h = html(p); if (!h) fail(`페이지가 없다: ${p}`); else if (p !== 's') canonical(h, p); }
const hoods = readJson<Hoods>(join(OUT, 'data', 'today.json')).hoods;
if (Object.keys(hoods).length < 50) fail(`오늘 딱지가 있는 동네가 ${Object.keys(hoods).length}곳뿐이다`);
for (const [r, list] of Object.entries(hoods)) if (!site.regions.some(x => x.slug === r) || list.some(s => !site.stores[s])) fail(`동네의 오늘 딱지가 없는 가게를 가리킨다: ${r} ${list.join(', ')}`);
for (const f of ['sitemap.xml', 'robots.txt', 'data/ai-index.json', 'data/aliases.json', `data/facts/${site.week}.json`]) if (!existsSync(join(OUT, f))) fail(`파일이 없다: ${f}`);

console.log(`- 결과물: 파일 ${fmt(files)}개, ${mb(bytes)} (예산 ${fmt(MAX_FILES)}개, ${mb(MAX_BYTES)})`);
console.log(`- 첫 화면 HTML: 글자 ${fmt(homeText.length)}자, GenRank.com 원본 링크 ${fmt((home.match(/href="https:\/\/www\.genrank\.com\//g) ?? []).length)}개(가게 ${gen('e')}, 질문 ${gen('q')}, 지역 순위 ${gen('c')}), 오늘의 가게 ${one.name}`);
console.log(`- 출처 줄을 본 페이지 ${fmt(checked)}쪽, GenRank.com 원본 링크 ${fmt(links)}개`);
writeFileSync(join(RAW, 'links.json'), JSON.stringify({ pages: checked, links }));                // README에 적은 수가 맞는지 tools/check-readme.ts 가 견준다
if (bad.length) { console.log(`- 어긋난 곳 ${bad.length}건`); for (const b of bad.slice(0, 30)) console.log(`  - ${b}`); process.exit(1); }
console.log('- 검사를 모두 지났다');
