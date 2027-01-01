// README에 옮겨 적은 값이 빌드한 사이트와 같은지 본다. 하나라도 다르면 실패해서 올라가지 않는다.
//   꾸밈 코드와 색값 · 첫 화면의 위에서 몇 px · 주소마다 다른 제목 · 원본 링크가 든 HTML과 그 수 · 그 주의 숫자 · 코드의 줄 번호
// 쓰는 법: npm run check:readme       (npm run build 와 npm run check:phone 뒤에 돌린다)
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SiteData } from '../app/lib/site';
import { bigWon } from '../app/lib/text';
import { RAW, ROOT, fmt, readJson } from './lib';

const read = (...p: string[]) => readFileSync(join(ROOT, ...p), 'utf8');
const md = read('README.md'), css = read('app', 'public', 'phone.css'), site = readJson<SiteData>(join(RAW, 'site', 'pages.json')), f = site.facts;
const page = (path: string) => { const p = join(ROOT, 'app', 'out', ...decodeURIComponent(path).split('/').filter(Boolean), 'index.html'); return existsSync(p) ? readFileSync(p, 'utf8') : ''; };
const bad: string[] = [], seen: string[] = [];
const same = (ok: boolean, what: string) => { if (!ok) bad.push(what); };

// 꾸밈 코드: README에 옮긴 줄이 phone.css에 글자 그대로, 같은 차례로 있는가. 빌드한 첫 HTML의 <style>에도 그대로 있는가
const told = (/```css\n([\s\S]*?)```/.exec(md)?.[1] ?? '').split('\n').filter(Boolean), sheet = css.split('\n'), style = /<style[^>]*>([\s\S]*?)<\/style>/.exec(page('/'))?.[1] ?? '';
let at = 0;
for (const line of told) { const i = sheet.indexOf(line, at); same(i >= 0, `phone.css에 그대로 있지 않은 줄: ${line}`); same(style.includes(line), `첫 HTML의 <style>에 없는 줄: ${line}`); if (i >= 0) at = i + 1; }
same(told.length >= 7, `README의 꾸밈 코드가 ${told.length}줄뿐이다`);
const colors = [...new Set([...md.matchAll(/`(#[0-9a-f]{6})`/gi)].map(m => m[1]!.toLowerCase()))];
const both = css + read('app', 'app', 'globals.css');
for (const c of colors) same(both.toLowerCase().includes(c), `꾸밈 파일에 없는 색: ${c}`);
seen.push(`꾸밈 코드 ${told.length}줄, 색 ${colors.length}가지`);

// 글로 옮긴 첫 화면: 적은 글이 빌드한 첫 HTML에 있고, 적은 자리가 브라우저가 그린 자리와 같은가. 오늘의 가게는 날마다 바뀌므로, README에 옮긴 날의 가게일 때만 견준다
type Spot = { name: string; top: number; w: number; h: number; font: string };
const { layout, common } = readJson<{ layout: Spot[]; common: number }>(join(RAW, 'phone.json')), sketch = /\n```\n( *0px[\s\S]*?)```/.exec(md)?.[1] ?? '', rows = [...sketch.matchAll(/^ *(\d+)px {2}(.+)$/gm)];          // 지도는 ░, 딱지는 ┌│┊└로 그린다
const words = page('/').replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, '').replace(/<br\/?>/g, ' ').replace(/<[^>]+>/g, '').replace(/\u00a0|&nbsp;/g, ' ');
if (sketch.includes(`AI가 추천한 ${site.stores[site.front.slug]!.name}\n`)) {
  for (const [, top, what] of rows.slice(1)) same(layout.some(x => Math.abs(x.top - +top!) <= 1), `첫 화면의 ${top}px에 아무것도 없다: ${what}`);
  for (const line of sketch.split(/\n|┊| {2,}/).map(l => l.replace(/^ *(?:\d+px)?/, '').replace(/[░│┌┐└┘┬┴─━₩■()[\]]/g, '').trim()).filter(l => l && !/^빨간 길가 +파란 차|입체로 보기/.test(l))) same(words.replace(/\s+/g, ' ').includes(line.replace(/\s+/g, ' ')), `첫 HTML에 없는 글: ${line}`);
}
same(rows.length >= 9, `README에 글로 옮긴 첫 화면이 모자라다 (${rows.length}줄)`);
const fit = [...(/^- (374px까지는 .*)$/m.exec(md)?.[1] ?? '').matchAll(/(\d+)px/g)].map(m => +m[1]!);
for (const x of fit) same(new RegExp(`\\b${x}px`).test(css), `phone.css에 없는 값: ${x}px`);
same(fit.length >= 6, 'README에 폭마다 바뀌는 값이 없다');
same(common === 0, `흔한 모양이 ${common}곳 있다`);
seen.push(`글로 옮긴 첫 화면 ${rows.length}줄`);

// 정해 둔 값만 쓴 자리의 수: npm run check:style 이 센 것과 같은가
const style2 = readJson<{ size: number; weight: number; gap: number }>(join(RAW, 'style.json')), told3 = /글자 크기 (\d+)곳, 굵기 (\d+)곳, 여백 (\d+)곳/.exec(md);
same(!!told3 && +told3[1]! === style2.size && +told3[2]! === style2.weight && +told3[3]! === style2.gap, `정해 둔 값을 쓴 자리의 수가 다르다: 글자 크기 ${style2.size}곳, 굵기 ${style2.weight}곳, 여백 ${style2.gap}곳`);
seen.push('정해 둔 값을 쓴 자리');

// 아이폰과 안드로이드에서 열어 본 기록(docs/phones.md)과 같은가
const phones = read('docs', 'phones.md'), told2 = /배포한 주소를 (아이폰 \d+)\(iOS ([\d.]+)\)의 사파리와 (안드로이드 \d+)의 크롬에서/.exec(md), hits = /초속 ([\d.]+)m에는 들썩이고 ([\d.]+)m에는 넘어감/.exec(md), small = /^\| 44px보다 작은 누르는 칸 \| (\d+)개 중 0개 \| (\d+)개 중 0개 \|$/m.exec(md);
same(!!told2 && phones.includes(told2[1]!.replace('아이폰', 'iPhone')) && phones.includes(`iOS ${told2[2]}`) && phones.includes(told2[3]!), 'README의 휴대폰 이름이 docs/phones.md 와 다르다');
same(!!hits && new RegExp(`초속 ${hits[1]}m \\| .* \\| 그대로`).test(phones) && new RegExp(`초속 ${hits[2]}m \\| .* \\| 넘어감`).test(phones), '내려친 기록이 docs/phones.md 와 다르다');
same(!!small && phones.includes(`| ${small[1]}개 가운데 0개 | ${small[2]}개 가운데 0개 |`) && /\| 가로 넘침 \| 0px \| 0px \|/.test(phones), '휴대폰에서 잰 값이 docs/phones.md 와 다르다');
if (md.includes('접근성·권장 사항·검색 모두 100')) for (const k of ['첫 화면', '가게', '질문']) same(phones.includes(`| ${k} | 100 | 100 | 100 |`), `${k}의 Lighthouse 점수가 100이 아니다`);
seen.push('휴대폰에서 열어 본 기록');

// 주소마다 다른 제목
const titles = [...md.matchAll(/^\| \[`(\/[erqw]\/[^`]*)`\]\([^)]*\) \| (.+?) \| \[그림\]/gm)].map(m => [m[1]!, m[2]!] as const);
const flat = (h: string) => { try { return decodeURIComponent(h.replace(/%(?![0-9A-F]{2})/gi, '%25')); } catch { return h; } };
const meta = (h: string, k: string) => flat(new RegExp(`<meta (?:name|property)="${k}" content="([^"]*)"`).exec(h)?.[1] ?? '').replace(/&amp;/g, '&');
const heads = [...md.matchAll(/^<!-- (\/[erqw]\/\S+) -->\n<title>(.+)<\/title>\n<meta name="description" content="(.+) …">\n<meta property="og:image" content="(.+)">$/gm)];          // 배포한 쪽의 머리글에서 옮긴 제목, 설명, 공유 그림
for (const [, path, title, about, og] of heads) {
  const h = page(path!); titles.push([path!, title!]);
  same(meta(h, 'description').startsWith(about!), `${path}의 설명이 다르다: ${meta(h, 'description').slice(0, 80)}`); same(meta(h, 'og:image') === og, `${path}의 공유 그림이 다르다: ${meta(h, 'og:image')}`);
}
same(heads.length >= 2, `README에 옮긴 머리글이 ${heads.length}쪽뿐이다`);
for (const [path, title] of titles) { const got = /<title>([^<]*)/.exec(page(path))?.[1]?.replace(/&amp;/g, '&') ?? '없음'; same(got === title, `제목이 다르다: ${path} 는 "${got}"`); }
const blocks = [...md.matchAll(/```ts\n([\s\S]*?)```/g)].map(m => m[1]!), rowsOf = (key: string) => (blocks.find(b => b.startsWith(key)) ?? '').split('\n').filter(Boolean), built = rowsOf('const title'), said = rowsOf('mapSlow:'), say = read('app', 'lib', 'load.ts').split('\n').map(l => l.trim()), store = read('app', 'app', 'e', '[slug]', 'page.tsx').split('\n').map(l => l.trim());      // 제목과 설명을 짓는 코드도 글자 그대로인가
for (const line of built) same(store.includes(line), `app/app/e/[slug]/page.tsx에 그대로 있지 않은 줄: ${line}`);
same(built.length >= 3, `README의 제목 짓는 코드가 ${built.length}줄뿐이다`);
for (const line of said) same(say.includes(line), `app/lib/load.ts에 그대로 있지 않은 줄: ${line}`);          // 안 될 때 화면에 나오는 말
same(said.length >= 4, `README에 옮긴 안내 말이 ${said.length}줄뿐이다`);
same(titles.length >= 6, `README에 적은 제목이 ${titles.length}개뿐이다`);
if (md.includes('`/robots.txt`는 `Allow: /`')) { const bot = read('app', 'out', 'robots.txt'); same(/^Allow: \/$/m.test(bot) && !/Disallow/i.test(bot) && heads.every(h => !/noindex/.test(page(h[1]!))), 'README에 적은 것과 달리 검색을 막은 데가 있다'); }
seen.push(`제목 ${titles.length}개`);

// 원본 링크가 든 HTML과 그 수
const plain = (h: string) => decodeURIComponent(h.replace(/%(?![0-9A-F]{2})/gi, '%25')).replace(/ target="_blank" rel="noopener"/g, '').replace(/<!-- -->/g, '').replace(/\u00a0|&nbsp;/g, ' ').replace(/dateTime=/g, 'datetime=');
const link = [...md.matchAll(/```html\n([\s\S]*?)\n```/g)].map(m => m[1]!).find(x => x.includes('www.genrank.com'))?.replace(/\n/g, ' ') ?? '', linked = [...new Set([...md.matchAll(/\/ddakji(\/e\/[^)\s]+)\)/g)].map(m => m[1]!))];
same(!!link && linked.some(p => plain(page(p)).includes(link)), 'README의 HTML이 README에 링크한 가게 화면 어디에도 없다');
const count = (page('/').match(/href="https:\/\/www\.genrank\.com\//g) ?? []).length;
for (const m of md.matchAll(/첫 화면에(?:만)? (\d+)개/g)) same(+m[1]! === count, `첫 화면의 원본 링크는 ${count}개인데 README에는 ${m[1]}개`);
seen.push(`원본 링크 ${count}개`);

// 그 주의 숫자. 새 측정이 들어와 주가 바뀌었으면 README가 그 주의 값이라고 밝힌 날짜만 본다
if (md.includes(`${site.week} 측정`)) for (const [what, v] of Object.entries({ '이번 주 딱지 값': bigWon(f.bill!.most), '받은 답': `${fmt(f.answers)}`, '주차를 말한 답': `${fmt(f.park)}`, '위치를 정한 가게': `${fmt(f.placed)}곳`, '구역이 앞에 있는 가게': `${fmt(f.near)}곳`, '질문': `${fmt(f.questions)}개` })) same(md.includes(v), `${what}이 다르다: 사이트는 ${v}`);
else console.log(`- README의 숫자는 지난 주의 것이다. 사이트는 ${site.week} 측정`);

// 코드의 줄 번호
const lines = [...md.matchAll(/`([\w/[\].-]+\.(?:ts|tsx|mjs))`[^`\n]{0,8}?(\d+)번째 줄/g)].map(m => [m[1]!, +m[2]!] as const);
const want: Record<string, RegExp> = { 'tools/genrank.ts': /PARK|BAN/, 'app/app/e/[slug]/page.tsx': /generateMetadata/ };
for (const [file, n] of lines) if (want[file]) same(want[file]!.test(read(file).split('\n')[n - 1] ?? ''), `${file} ${n}번째 줄이 다르다`);
const api = read('tools', 'fetch-genrank.ts').split('\n');
for (const m of md.matchAll(/`GET (\/api\/v2\/[\w/]+)` \((\d+)번째 줄\)/g)) same((api[+m[2]! - 1] ?? '').includes(m[1]!.replace('/api/v2', '')), `tools/fetch-genrank.ts ${m[2]}번째 줄에 ${m[1]} 이 없다`);
seen.push('코드의 줄 번호');

console.log(`- README를 사이트와 맞춰 봤다: ${seen.join(', ')}`);
if (bad.length) { console.log(`- 어긋난 곳 ${bad.length}건`); bad.slice(0, 30).forEach(b => console.log(`  - ${b}`)); process.exit(1); }
console.log('- README의 값이 모두 사이트와 같다');
