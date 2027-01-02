// README와 docs/details.md에 옮겨 적은 코드와 값이 실제와 같은지 본다. 하나라도 다르면 실패해서 올라가지 않는다.
//   코드(적은 파일에 글자 그대로 있는가) · 화면을 잰 값 · 고른 가게마다의 딱지 · 쪽마다의 제목 · 원본 링크가 든 HTML과 그 수 · 그 주의 숫자 · 파일로 가는 링크
// 쓰는 법: npm run check:readme       (npm run build 와 npm run check:phone 뒤에 돌린다)
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ZONE_WHY, type ZoneKind } from '../lib/fines';
import { walkMin } from '../lib/geo';
import { lotName } from '../lib/judge';
import type { SiteData } from '../lib/site';
import { bigWon } from '../lib/text';
import { lotFor, type Weekend } from '../lib/when';
import { RAW, ROOT, fmt, readJson } from './lib';

const read = (...p: string[]) => readFileSync(join(ROOT, ...p), 'utf8');
const md = read('README.md'), doc = read('docs', 'details.md'), site = readJson<SiteData>(join(RAW, 'site', 'pages.json')), f = site.facts;
const flat = (h: string) => { try { return decodeURIComponent(h.replace(/%(?![0-9A-F]{2})/gi, '%25')); } catch { return h; } };
const page = (path: string) => { const p = join(ROOT, 'out', ...flat(path).split('/').filter(Boolean), 'index.html'); return existsSync(p) ? readFileSync(p, 'utf8') : ''; };
const bad: string[] = [], seen: string[] = [], same = (ok: boolean, what: string) => { if (!ok) bad.push(what); };
const refs = new Map([...md.matchAll(/^\[(\w+)\]: (\S+)$/gm)].map(m => [m[1]!, flat(new URL(m[2]!).pathname.replace(/^\/ddakji/, ''))])), slugOf = (ref: string) => /^\/e\/([^/]+)\//.exec(refs.get(ref) ?? '')?.[1] ?? '';

// 코드: [`파일`](…): 바로 아래에 옮긴 줄이 그 파일에 글자 그대로 있는가. …는 줄인 자리다
let code = 0;
for (const [, file, body] of md.matchAll(/\[`([\w/[\].-]+\.(?:ts|tsx|css|mjs))`\]\([^)]*\):\n\n```(?:ts|tsx|css|js)\n([\s\S]*?)\n```/g)) {
  const tidy = (l: string) => l.trim().replace(/ {2,}/g, ' '), src = read(file!).split('\n').map(tidy);
  for (const line of body!.split('\n').map(tidy).filter(l => l && l !== '…' && l !== '}' && !l.startsWith('// 마지막 결과'))) { code++; same(src.includes(line), `${file}에 그대로 있지 않은 줄: ${line}`); if (file!.endsWith('globals.css')) same(page('/').includes(line), `첫 HTML에 그대로 있지 않은 꾸밈: ${line}`); }
}
same(code >= 10, `README에 옮긴 코드가 ${code}줄뿐이다`); seen.push(`옮긴 코드 ${code}줄`);

// 화면 대목: 첫 화면의 자리 그림, 정한 것마다 잰 값, 시험이 찍은 줄이 방금 잰 것(npm run check:phone, check:style)과 같은가
type Spot = { name: string; top: number; w: number; h: number; font: string };
type Told = { odd: number; sizes: number[]; say: string[] };
const { layout, told: m } = readJson<{ layout: Spot[]; told: Told }>(join(RAW, 'phone.json')), gaps = readJson<{ gap: number }>(join(RAW, 'style.json')).gap, at = (name: string) => layout.find(x => x.name === name)!, font = (name: string) => parseFloat(at(name).font);
const [title, map, paper, price, send, keep, ask] = ['제목 두 줄', '지도', '딱지 한 장', '딱지에 적힌 값', '[딱지 보내기]', '[약속에 담기]', '가게를 넣는 칸'].map(at) as [Spot, Spot, Spot, Spot, Spot, Spot, Spot];
const spots = [title.top, font(title.name), map.top, map.w, map.h, paper.top, paper.w, paper.h, font(price.name), send.top, send.w, send.h, keep.w, keep.h, ask.top, ask.w, ask.h], wire = /브라우저로 잰 자리:\n\n```\n([\s\S]*?)\n```/.exec(md)?.[1] ?? '', drawn = [...wire.replace(/\d+만 원/g, '').matchAll(/\d+/g)].map(x => +x[0]);
same(drawn.length === spots.length && drawn.every((n, i) => Math.abs(n - spots[i]!) <= 1), `첫 화면의 자리: 잰 값은 ${spots.join(' ')}인데 README에는 ${drawn.join(' ')}`);      // 글자를 그리는 컴퓨터마다 자리가 1px까지 다르다
const cells = new Map([...md.matchAll(/^\| ([^|]+) \| [^|]+ \| ([^|]+) \|$/gm)].map(c => [c[1]!, c[2]!])), wants: Record<string, string> = { '색': `이름 붙인 색 밖의 색 ${m.odd}`, '글꼴': `그려진 글자 ${m.sizes.join(' ')}px뿐`, '여백': `${gaps}곳 모두 4의 배수` };
for (const [k, want] of Object.entries(wants)) same(cells.get(k) === want, `화면의 표에서 ${k}: 잰 값은 "${want}"인데 README에는 "${cells.get(k) ?? ''}"`);
const ran = /\$ npm run check:phone\n([\s\S]*?)\n```/.exec(md)?.[1]?.split('\n') ?? [], even = (s: string) => s.replace(/요소 [\d,]+개/, '요소 N개');      // 훑은 요소의 수는 그날 나오는 가게에 따라 조금씩 다르다
same(ran.length === m.say.length && m.say.every((l, i) => even(l) === even(ran[i]!)), `시험이 찍은 줄이 다르다: ${m.say.filter((l, i) => even(l) !== even(ran[i] ?? '')).join(' / ')}`);
seen.push(`잰 자리 ${spots.length}개, 잰 값 ${Object.keys(wants).length + 1}줄, 시험이 찍은 줄 ${ran.length}개`);
// 실제 사파리와 크롬, Lighthouse에서 잰 값은 docs/phones.md 의 기록과 같아야 한다
const log = readFileSync('docs/phones.md', 'utf8'), tap = /누르는 칸 가운데 44px보다 작은 것 \| (\d+)개 가운데 (\d+)개 \| (\d+)개 가운데 (\d+)개/.exec(log)!.slice(1).map(Number), score = [...log.matchAll(/^\| [^|]+ \| (\d+) \| (\d+) \| (\d+) \| \d+ \(/gm)];
same(!!cells.get('누르는 칸')?.includes(`${tap[0]! + tap[2]!}개 가운데 작은 것 ${tap[1]! + tap[3]!}(`) && /가로 넘침 \| 0px \| 0px/.test(log), `휴대폰 기록의 누르는 칸은 ${tap.join(', ')}이다`);
same(score.length === 5 && score.every(r => r.slice(1).every(n => n === '100')), `Lighthouse 기록이 모두 100은 아니다: ${score.map(r => r.slice(1).join(' ')).join(', ')}`);

// 고른 가게마다의 딱지
const picks = [...md.matchAll(/^\| [^|]*\[([^\]]+)\]\[(\w+)\][^|]*\| ([^|]+) \| ([^|]+) \|$/gm)];
for (const [, name, ref, won, why] of picks) {
  const s = site.stores[slugOf(ref!)], k = s?.door.kind as ZoneKind | null, a = s?.door.amount ?? 0;
  same(s?.name === name, `${name}의 주소가 다르다: ${refs.get(ref!)}`);
  same(won === (!a ? '없음' : k === 'school' ? `${a}만 원 / 4만 원` : `${k === 'hydrant' ? '최대 ' : ''}${a}만 원`), `${name}의 딱지는 ${a}만 원(${k})인데 README에는 ${won}`);
  same(why === (!a ? '30m 안에 금지 구역이 안 보임' : k === 'school' ? '어린이 보호구역 근처' : ZONE_WHY[k!]), `${name}의 까닭이 다르다: ${k ? ZONE_WHY[k] : '없음'}`);
}
same(picks.length >= 4, `README에 적은 가게가 ${picks.length}곳뿐이다`); seen.push(`가게 ${picks.length}곳`);
const give = /넘기면 (\d+)만 원이 ([\d,]+)원으로 바뀝니다\((?:\S+ )?(\S+) 앞/.exec(md), who = site.stores[slugOf('sent')], table = readJson<Weekend>(join(ROOT, 'data', 'lots-weekend.json'));       // 친구가 받는 딱지의 보기. 평일, 토요일, 일요일 어느 날에 열어도 같은 값이어야 한다
const spots3 = ['2027-01-08', '2027-01-09', '2027-01-10'].map(day => who && lotFor(who.lots, { day, hour: 19 }, table)), lot = spots3[0]?.lot;
same(!!give && !!lot && who!.name === give[3] && who!.door.amount === +give[1]! && spots3.every(o => o?.open && o.lot.n === lot.n) && lot.fee === +give[2]!.replace(/,/g, ''), `친구가 받는 딱지의 보기가 다르다: ${lot ? `${lotName(lot.n)} ${lot.fee}원 ${walkMin(lot.d)}분` : '주차장 없음'}`);

const told = /"([^"]+)"라며 추천한 (\S+) 앞도 (.+?), (최대 )?(\d+)만 원/.exec(md), said = site.front.said.find(r => r.name === told?.[2]);       // AI가 주차가 된다고 한 가게의 딱지
same(!!said && said.say!.includes(told![1]!) && said.why === told![3] && said.won === +told![5]!, `AI가 한 말의 보기가 다르다: ${told?.[0] ?? '없음'}`);

// 쪽마다의 제목. README에는 사이트 이름을 뺀 것을 적는다
const meta = (h: string, k: string) => flat(new RegExp(`<meta (?:name|property)="${k}" content="([^"]*)"`).exec(h)?.[1] ?? '').replace(/&amp;/g, '&');
const heads = [...(/^나온 제목: (.+)$/m.exec(md)?.[1] ?? '').matchAll(/\[(.+?)\]\[(\w+)\](?: · |$)/g)].map(x => [refs.get(x[2]!) ?? '', x[1]!]);
for (const [path] of heads) { const h = page(path!); same(meta(h, 'description').length > 40, `${path}의 설명이 짧다: ${meta(h, 'description')}`); same(meta(h, 'og:image').includes(path!.split('/')[2]!), `${path}의 공유 그림이 다르다: ${meta(h, 'og:image')}`); }
same(heads.length >= 2, `README에 옮긴 제목이 ${heads.length}쪽뿐이다`);
const titles = heads.concat([...doc.matchAll(/^\| \[`(\/[^`]*)`\]\([^)]*\) \| (.+?) \| \[그림\]/gm)].map(m => [m[1]!, m[2]!.replace(/ · 딱지 값$/, '')]));
for (const [path, title] of titles) { const got = /<title>([^<]*)/.exec(page(path!))?.[1]?.replace(/&amp;/g, '&').replace(/ · 딱지 값$/, '') ?? '없음'; same(got === title, `제목이 다르다: ${path} 는 "${got}"`); }
same(titles.length >= 6, `적은 제목이 ${titles.length}개뿐이다`); seen.push(`제목 ${titles.length}개`);
const bot = read('out', 'robots.txt'); same(/^Allow: \/$/m.test(bot) && !/Disallow/i.test(bot) && !titles.some(([p]) => /noindex/.test(page(p!))), '검색을 막은 데가 있다');

// 원본 링크가 든 HTML과 그 수
const plain = (h: string) => flat(h).replace(/<(span|svg)[^>]*>.*?<\/\1>/gs, '').replace(/ (?:target|rel|title|aria-label|class)="[^"]*"/g, '').replace(/<!-- -->/g, '').replace(/<i>[^<]*<\/i>/g, '').replace(/\u00a0|&nbsp;/g, ' ').replace(/dateTime=/g, 'datetime=');
const row = /```html\n([\s\S]*?)\n```/.exec(md)?.[1] ?? '', first = page('/'), count = (first.match(/href="https:\/\/www\.genrank\.com\//g) ?? []).length;
same(row.includes('www.genrank.com/ko-kr/e/') && plain(first).includes(row), 'README에 옮긴 HTML이 첫 화면에 없다');
for (const m of md.matchAll(/첫 화면에(?:만)? (\d+)개/g)) same(+m[1]! === count, `첫 화면의 원본 링크는 ${count}개인데 README에는 ${m[1]}개`);
seen.push(`원본 링크 ${count}개`);

// 그 주의 숫자. 새 측정이 들어와 주가 바뀌었으면 글이 그 주의 값이라고 밝힌 날짜만 본다
const ten = ['한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'][Math.round((f.seoul.near / f.seoul.placed) * 10) - 1];
if (md.includes(`${site.week} 측정`)) for (const [what, v] of Object.entries({ '이번 주 딱지 값': bigWon(f.bill!.most), '받은 답': `${fmt(f.answers)}편`, '주차를 말한 답': `${fmt(f.park)}편`, '금지를 말한 답': `${fmt(f.ban)}편`, '서울에서 위치를 정한 가게': `${fmt(f.seoul.placed)}곳`, '서울에서 앞에 구역이 있는 가게': `${fmt(f.seoul.near)}곳`, '앞에 구역이 있는 가게': `${fmt(f.near)}곳`, '질문': `질문 ${fmt(f.questions)}개`, '열 곳 중': `열 곳 중 ${ten} 곳` })) same(md.includes(v), `${what}: 사이트는 ${v}`);
else console.log(`- README의 숫자는 지난 주의 것이다. 사이트는 ${site.week} 측정`);

// 아이폰과 안드로이드에서 열어 본 기록, 파일로 가는 링크
const phones = read('docs', 'phones.md'), named = /(아이폰 \d+) 사파리와 (안드로이드 \d+) 크롬/.exec(md);
if (md.includes('접근성·권장 사항·검색 모두 100')) for (const k of ['첫 화면', '가게', '질문']) same(phones.includes(`| ${k} | 100 | 100 | 100 |`), `${k}의 Lighthouse 점수가 100이 아니다`);
same(!!named && phones.includes(named[1]!.replace('아이폰', 'iPhone')) && phones.includes(named[2]!), 'README의 휴대폰 이름이 docs/phones.md 와 다르다');
const links = [...[...md.matchAll(/\]\((?!https?:|#)([^)\s]+)\)/g)].map(m => flat(m[1]!)), ...[doc, phones, read('docs', 'phone.md')].flatMap(x => [...x.matchAll(/\]\((?!https?:|#)([^)\s]+)\)/g)]).map(m => join('docs', flat(m[1]!)))];
for (const l of links) same(existsSync(join(ROOT, l.split('#')[0]!)), `없는 파일로 가는 링크: ${l}`);
seen.push(`파일 링크 ${links.length}개`);

console.log(`- README를 사이트와 맞춰 봤다: ${seen.join(', ')}`);
if (bad.length) { console.log(`- 어긋난 곳 ${bad.length}건`); bad.slice(0, 30).forEach(b => console.log(`  - ${b}`)); process.exit(1); }
console.log('- README의 값이 모두 사이트와 같다');
