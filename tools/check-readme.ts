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

// 꾸밈 코드: README의 줄마다 같은 선택자, 같은 폭에서 같은 값인가
type Rule = { media: string; pick: string; set: Map<string, string> };
function rules(text: string, media = ''): Rule[] {
  const out: Rule[] = [], s = text.replace(/\/\*[\s\S]*?\*\//g, '');
  for (let i = 0; i < s.length;) {
    const open = s.indexOf('{', i); if (open < 0) break;
    let deep = 1, j = open + 1; for (; deep && j < s.length; j++) deep += s[j] === '{' ? 1 : s[j] === '}' ? -1 : 0;
    const head = s.slice(i, open).trim().replace(/\s+/g, ' '), body = s.slice(open + 1, j - 1); i = j;
    if (head.startsWith('@media')) out.push(...rules(body, head));
    else if (!head.startsWith('@')) for (const pick of head.split(/,\s*/)) out.push({ media, pick, set: new Map(body.split(';').map(d => d.split(/:(.*)/s).slice(0, 2).map(x => x?.trim().replace(/\s+/g, ' ') ?? '') as [string, string]).filter(([k]) => k)) });
  }
  return out;
}
const real = rules(css), told = rules(/```css\n([\s\S]*?)```/.exec(md)?.[1] ?? '');
for (const r of told) for (const [k, v] of r.set) same(real.some(x => x.media === r.media && x.pick === r.pick && x.set.get(k) === v), `꾸밈 코드가 다르다: ${r.media} ${r.pick} { ${k}: ${v} }`);
same(told.length >= 6, `README의 꾸밈 코드가 ${told.length}줄뿐이다`);
const colors = [...new Set([...md.matchAll(/`(#[0-9a-f]{6})`/gi)].map(m => m[1]!.toLowerCase()))];
for (const c of colors) same(css.includes(c), `phone.css에 없는 색: ${c}`);
seen.push(`꾸밈 코드 ${told.length}줄, 색 ${colors.length}가지`);

// 첫 화면의 자리
const { layout } = readJson<{ layout: { name: string; top: number }[] }>(join(RAW, 'phone.json')), spots = [...md.matchAll(/^\| ([\d,]+)px \|/gm)].map(m => +m[1]!.replace(',', ''));
for (const y of spots) same(layout.some(o => Math.abs(o.top - y) <= 1), `첫 화면의 ${y}px에 오는 것이 없다 (잰 자리: ${layout.map(o => `${o.name} ${o.top}`).join(', ')})`);
same(spots.length >= 5, `README에 적은 자리가 ${spots.length}개뿐이다`);
seen.push(`첫 화면의 자리 ${spots.length}곳`);

// 주소마다 다른 제목
const titles = [...md.matchAll(/^\| \[`(\/[erqw]\/[^`]*)`\]\([^)]*\) \| (.+?) \| \[그림\]/gm)].map(m => [m[1]!, m[2]!] as const);
titles.push(...[...md.matchAll(/`(\/[erqw]\/[^`]*)`의 제목은 "([^"]+)"/g)].map(m => [m[1]!, `${m[2]} · 딱지 값`] as const));
for (const [path, title] of titles) { const got = /<title>([^<]*)/.exec(page(path))?.[1]?.replace(/&amp;/g, '&') ?? '없음'; same(got === title, `제목이 다르다: ${path} 는 "${got}"`); }
same(titles.length >= 4, `README에 적은 제목이 ${titles.length}개뿐이다`);
seen.push(`제목 ${titles.length}개`);

// 원본 링크가 든 HTML과 그 수
const plain = (h: string) => decodeURIComponent(h.replace(/%(?![0-9A-F]{2})/gi, '%25')).replace(/ target="_blank" rel="noopener"/g, '').replace(/<!-- -->/g, '').replace(/dateTime=/g, 'datetime=');
const link = /```html\n([\s\S]*?)\n```/.exec(md)?.[1] ?? '', from = /genrank\.com\/ko-kr\/e\/([^"]+)"/.exec(link)?.[1] ?? '';
same(!!link && plain(page(`/e/${from}/`)).includes(link), `README의 HTML이 /e/${from}/ 화면에 없다`);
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
