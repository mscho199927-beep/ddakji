// README와 docs/details.md에 옮겨 적은 코드와 값이 실제와 같은지 본다. 하나라도 다르면 실패해서 올라가지 않는다.
//   코드(적은 파일에 글자 그대로 있는가) · 화면을 잰 값 · 고른 가게마다의 딱지 · 쪽마다의 제목 · 원본 링크가 든 HTML과 그 수 · 그 주의 숫자 · 파일로 가는 링크
// 쓰는 법: npm run check:readme       (npm run build 와 npm run check:phone 뒤에 돌린다)
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ZONE_WHY, type ZoneKind } from '../lib/fines';
import { walkMin } from '../lib/geo';
import { lotName } from '../lib/judge';
import type { SiteData } from '../lib/site';
import { bigWon, moneyText } from '../lib/text';
import { lotFor, type Weekend } from '../lib/when';
import { RAW, ROOT, fmt, readJson } from './lib';

const read = (...p: string[]) => readFileSync(join(ROOT, ...p), 'utf8');
const md = read('README.md'), doc = read('docs', 'details.md'), site = readJson<SiteData>(join(RAW, 'site', 'pages.json')), f = site.facts;
const flat = (h: string) => { try { return decodeURIComponent(h.replace(/%(?![0-9A-F]{2})/gi, '%25')); } catch { return h; } };
const page = (path: string) => { const p = join(ROOT, 'out', ...flat(path).split('/').filter(Boolean), 'index.html'); return existsSync(p) ? readFileSync(p, 'utf8') : ''; };
const bad: string[] = [], seen: string[] = [], same = (ok: boolean, what: string) => { if (!ok) bad.push(what); };
const files = new Map([...md.matchAll(/^\[(\w+)\]: ((?!https?:)\S+)$/gm)].map(m => [m[1]!, m[2]!]));                          // 저장소의 파일로 가는 링크. 주소는 글의 맨 아래에 모아 둔다
const refs = new Map([...md.matchAll(/^\[(\w+)\]: (https?:\S+)$/gm)].map(m => [m[1]!, flat(new URL(m[2]!).pathname.replace(/^\/ddakji/, ''))])), slugOf = (ref: string) => /^\/e\/([^/]+)\//.exec(refs.get(ref) ?? '')?.[1] ?? '';

// 코드: [`파일`][f1]: 바로 아래에 옮긴 줄이 그 파일에 글자 그대로 있는가. …는 줄인 자리다
let code = 0;
for (const [, file, ref, body] of md.matchAll(/\[`([\w/[\].-]+\.(?:ts|tsx|css|mjs))`\]\[(\w+)\](?::|\)\.)\n\n```(?:ts|tsx|css|js)\n([\s\S]*?)\n```/g)) {
  same(files.get(ref!) === file, `${file}로 가는 링크가 ${files.get(ref!)}로 간다`);
  const tidy = (l: string) => l.trim().replace(/ {2,}/g, ' '), src = read(file!).split('\n').map(tidy);
  for (const line of body!.split('\n').map(tidy).filter(l => l && l !== '…' && l !== '}' && !l.startsWith('// 마지막 결과'))) { code++; same(src.includes(line), `${file}에 그대로 있지 않은 줄: ${line}`); if (file!.endsWith('globals.css')) same(page('/').includes(line), `첫 HTML에 그대로 있지 않은 꾸밈: ${line}`); }
}
same(code >= 10, `README에 옮긴 코드가 ${code}줄뿐이다`); seen.push(`옮긴 코드 ${code}줄`);

// 화면 대목: 정한 것마다 잰 값이 방금 잰 것(npm run check:phone, check:style)과 같은가
type Told = { odd: number; sizes: number[]; fits: string[]; over: number; low: number; asks: number; common: Record<string, number>; lines: Record<string, number>; screens: number; motion: { press: number; flip: number }; say: string[] };
const { layout, told: m } = readJson<{ layout: { name: string; top: number; left: number; w: number; h: number; font: string }[]; told: Told }>(join(RAW, 'phone.json')), gaps = readJson<{ gap: number }>(join(RAW, 'style.json')).gap, at = (name: string, as: 'box' | 'font') => { const o = layout.find(x => x.name === name)!; return `${o.top} ${{ '[딱지 보내기]': '보내기', '딱지 한 장': '딱지', '[딱지 넘기기]': '딱지 넘기기', '제목 두 줄': '제목', '설명 한 줄': '한 줄 설명', '가게를 넣는 칸': '가게 이름 넣는 칸' }[name] ?? name}(${as === 'font' ? `${parseInt(o.font)}px` : `${o.w}×${o.h}`}`; }, box = (name: string) => { const o = layout.find(x => x.name === name)!; return `${o.w}×${o.h}`; };
const two = [...md.matchAll(/^\| ([^|]+) \| ([^|]+) \|$/gm)], cells = { get: (k: string) => two.find(c => c[1]!.startsWith(k))?.[2] }, pull = m.say.find(l => l.includes('당기기'))!.replace('- 손가락으로 당기기: ', '').replace('40px이면 도로 붙음', '40px이면 도로 붙고').replace('점선이 뜯기고', '뜯기고'), wants: Record<string, string> = {
  '열자마자': `뜨는 창과 묻는 허락 ${m.asks}`,
  '순서: 얼마(제목), 왜(지도와 딱지), 보내기, 내 가게 넣기': `390×844에서 왼쪽 20px, 오른쪽 370px 두 선에 맞춰 y ${at('제목 두 줄', 'font')}), ${at('설명 한 줄', 'font')}), ${at('지도', 'box')}), ${at('딱지 한 장', 'box')}, 값 ${parseInt(layout.find(x => x.name === '딱지에 적힌 값')!.font)}px), ${at('[딱지 넘기기]', 'box')}), ${at('[딱지 보내기]', 'box')})와 약속에 담기(${box('[약속에 담기]')}), ${at('가게를 넣는 칸', 'box')})`, '보내기 단추까지 스크롤 없이': `${m.fits.join(', ').replaceAll('x', '×')} 모두`,
  '색은 이름 붙인 것만': `이름 붙인 색 밖의 색 ${m.odd}`, '글꼴 Pretendard 여섯 크기': `그려진 글자 ${m.sizes.join(' ')}px뿐`, '여백은 4의 배수': `${gaps}곳 모두 4의 배수`, '320~1280px에서 넘치지 않고': `넘침 ${m.over}, 가장 낮은 글자 ${m.low}:1`,
}, near = (a: string, b: string) => a.replace(/\d+/g, '#') === b.replace(/\d+/g, '#') && [...a.matchAll(/\d+/g)].every((x, i) => Math.abs(+x[0] - +[...b.matchAll(/\d+/g)][i]![0]) <= 1);      // 글자를 그리는 컴퓨터마다 자리가 1px까지 다르다
for (const [k, want] of Object.entries(wants)) { const got = cells.get(k) ?? ''; same(got === want || (k.startsWith('순서') && near(got, want)), `화면의 표에서 ${k}: 잰 값은 "${want}"인데 README에는 "${got}"`); }
const edge = (name: string) => { const o = layout.find(x => x.name === name)!; return [o.left, o.left + o.w]; };
same(['제목 두 줄', '딱지 한 장', '가게를 넣는 칸'].every(k => edge(k).join() === '20,370') && edge('[딱지 보내기]')[0] === 20 && edge('[약속에 담기]')[1] === 370, '첫 화면의 덩어리가 왼쪽 20px, 오른쪽 370px 두 선에 맞지 않는다');
same(m.screens === 9 && Object.values(m.lines).every(v => v === 0) && cells.get('잘린 글자, 겹친 글자') === '아홉 화면을 여섯 폭에서 훑어 모두 0' && md.includes('아홉 화면에서 잽니다'), `글줄: 화면 ${m.screens}개에서 잰 값은 ${JSON.stringify(m.lines)}`);
const shapes = Object.entries(m.common), even = (s: string) => s.replace(/요소 [\d,]+개/, '요소 N개'), looked = /요소 [\d,]+개/.exec(m.say.join(' '))![0];      // 훑은 요소의 수는 그날 나오는 가게에 따라 조금씩 다르다
same(shapes.every(([k, v]) => v === 0 && md.includes(`'${k}': `)) && even(md).includes('// 마지막 결과: 화면의 요소 N개에서 모두 0'), `흔한 모양: 잰 값은 "${shapes.map(([k, v]) => `${k} ${v}`).join(', ')}", ${looked}를 훑었다`);
same(/40px이면 도로 붙고, 120px이면 뜯기고/.test(pull) && md.includes('40px이면 도로 붙고, 120px이면 뜯깁니다'), `당겨 뜯기: 잰 값은 "${pull}"이다`);
const gapAt = /화면 옆 (\d+), 딱지 안 (\d+), 단추 사이 (\d+), 대목 사이 (\d+)px/.exec(md), css = read('app', 'globals.css');
same(!!gapAt && [`--pad: ${gapAt[1]}px`, `min-width: 0; padding: ${gapAt[2]}px`, `1fr 104px; gap: ${gapAt[3]}px`, `.h-sec { font-size: 20px; font-weight: 800; line-height: 1.3; margin: ${gapAt[4]}px 0`].every(x => css.includes(x)), `여백 ${gapAt?.[0] ?? '적은 것 없음'}이 app/globals.css와 다르다`);
const feel = /손가락을 따라 0~(\d+)도로 벌어지고, 한 칸마다 떨리고, 다 뜯기면 ([\d.]+)초 종이 소리\. 단추는 ([\d.]+)초에 눌리고 딱지는 ([\d.]+)초에 넘어감/.exec(cells.get('뜯고 넘기는 손맛') ?? ''), knock = read('lib', 'knock.ts');
same(!!feel && css.includes(`var(--pull, 0) * ${feel[1]}deg`) && knock.includes(`ctx.sampleRate * ${feel[2]})`) && /tick = .*vibrate\?\.\(5\)/.test(knock) && +feel[3]! === m.motion.press && +feel[4]! === m.motion.flip, `손맛이 lib/knock.ts, app/globals.css, 잰 빠르기와 다르다: ${cells.get('뜯고 넘기는 손맛')}`);
const form = /검은 테두리 (\d+)px, 위아래 반달 홈 (\d+)px, 세로로 찍힌 '절취선' (\d+)px/.exec(cells.get('딱지의 모양') ?? '');
same(!!form && css.includes(`.tk-paper { inset: ${form[1]}px;`) && css.includes(`--r: ${+form[2]! / 2}px; --x: var(--stub)`) && new RegExp(`\\.tk-cut,.*font-size: ${form[3]}px;.*writing-mode: vertical-rl`).test(css), `딱지의 모양이 app/globals.css와 다르다: ${cells.get('딱지의 모양')}`);
seen.push(`잰 값 ${Object.keys(wants).length + 7}줄`);
// 실제 사파리와 크롬, Lighthouse에서 잰 값은 docs/phones.md 의 기록과 같아야 한다
const log = readFileSync('docs/phones.md', 'utf8'), tap = /누르는 칸 가운데 44px보다 작은 것 \| (\d+)개 가운데 (\d+)개 \| (\d+)개 가운데 (\d+)개/.exec(log)!.slice(1).map(Number), score = [...log.matchAll(/^\| [^|]+ \| (\d+) \| (\d+) \| (\d+) \| \d+ \(/gm)];
same(!!cells.get('누르는 칸')?.includes(`${tap[0]! + tap[2]!}개 가운데 작은 것 ${tap[1]! + tap[3]!}`) && /가로 넘침 \| 0px \| 0px/.test(log), `휴대폰 기록의 누르는 칸은 ${tap.join(', ')}이다`);
same(score.length === 5 && score.every(r => r.slice(1).every(n => n === '100')), `Lighthouse 기록이 모두 100은 아니다: ${score.map(r => r.slice(1).join(' ')).join(', ')}`);

const fast = /^\| 첫 화면 \|.*\| ([\d.]+)초 \| ([\d.]+)초 \| ([\d.]+) \|$/m.exec(log);
same(!!fast && cells.get('구글 Lighthouse') === `다섯 화면의 접근성, 권장 사항, 검색 모두 100점. 첫 화면의 글은 ${fast[2]}초에 나오고 밀림 ${fast[3]}`, `첫 화면의 글은 ${fast?.[2]}초에 나오고 밀림은 ${fast?.[3]}이다`);

// 고른 가게마다의 딱지
const picks = [...md.matchAll(/^\| [^|]*\[([^\]]+)\]\[(\w+)\][^|]*\| ([^|,]+?)(?:, ([^|]+?))? \|$/gm)], short: Partial<Record<ZoneKind, string>> = { cross: '횡단보도' };
for (const [, name, ref, won, why] of picks) {
  const s = site.stores[slugOf(ref!)], k = s?.door.kind as ZoneKind | null, a = s?.door.amount ?? 0;
  same(s?.name === name, `${name}의 주소가 다르다: ${refs.get(ref!)}`);
  same(won === (!a ? '없음' : k === 'school' ? `${a}만 원 / 4만 원` : `${k === 'hydrant' ? '최대 ' : ''}${a}만 원`), `${name}의 딱지는 ${a}만 원(${k})인데 README에는 ${won}`);
  same((why ?? '') === (!a ? '' : k === 'school' ? '어린이 보호구역' : short[k!] ?? ZONE_WHY[k!]), `${name}의 까닭이 다르다: ${k ? ZONE_WHY[k] : '없음'}`);
}
same(picks.length >= 3, `README에 적은 가게가 ${picks.length}곳뿐이다`); seen.push(`가게 ${picks.length}곳`);
const give = /넘기면 초록으로 바뀌며 "([^"]+) 덜 내요"가 나옵니다\((?:\S+ )?([^)\s]+)\)/.exec(md), who = site.stores[slugOf('sent')], table = readJson<Weekend>(join(ROOT, 'data', 'lots-weekend.json'));       // 친구가 받는 딱지의 보기. 평일, 토요일, 일요일 어느 날에 열어도 같은 값이어야 한다
const spots3 = ['2027-01-08', '2027-01-09', '2027-01-10'].map(day => who && lotFor(who.lots, { day, hour: 19 }, table)), lot = spots3[0]?.lot;
same(!!give && !!lot && who!.name === give[2] && spots3.every(o => o?.open && o.lot.n === lot.n) && moneyText(who!.door.amount! * 10000 - lot.fee!) === give[1], `친구가 받는 딱지의 보기가 다르다: ${lot ? `${lotName(lot.n)} ${lot.fee}원 ${walkMin(lot.d)}분` : '주차장 없음'}`);

const told = /"([^"]+)"라며 추천한 (\S+) 앞도 (.+?), (최대 )?(\d+)만 원/.exec(md), said = site.front.said.find(r => r.name === told?.[2]);       // AI가 주차가 된다고 한 가게의 딱지
same(!!said && said.say!.includes(told![1]!) && said.why === told![3] && said.won === +told![5]!, `AI가 한 말의 보기가 다르다: ${told?.[0] ?? '없음'}`);

// 쪽마다의 제목. README에는 사이트 이름을 뺀 것을 적는다
const meta = (h: string, k: string) => flat(new RegExp(`<meta (?:name|property)="${k}" content="([^"]*)"`).exec(h)?.[1] ?? '').replace(/&amp;/g, '&');
const titles = [...doc.matchAll(/^\| \[`(\/[^`]*)`\]\([^)]*\) \| (.+?) \| \[그림\]/gm)].map(m => [m[1]!, m[2]!.replace(/ · 딱지 값$/, '')]), own = titles.filter(([p]) => /^\/[eqr]\//.test(p!));
for (const [path] of own) { const h = page(path!); same(meta(h, 'description').length > 40, `${path}의 설명이 짧다: ${meta(h, 'description')}`); same(meta(h, 'og:image').includes(path!.split('/')[2]!), `${path}의 공유 그림이 다르다: ${meta(h, 'og:image')}`); }
same(['e', 'q', 'r'].every(k => own.some(([p]) => p!.startsWith(`/${k}/`))), `docs/details.md에 가게, 질문, 지역 쪽의 제목이 모두 있지 않다`);
for (const [path, title] of titles) { const got = /<title>([^<]*)/.exec(page(path!))?.[1]?.replace(/&amp;/g, '&').replace(/ · 딱지 값$/, '') ?? '없음'; same(got === title, `제목이 다르다: ${path} 는 "${got}"`); }
same(titles.length >= 5, `적은 제목이 ${titles.length}개뿐이다`); seen.push(`제목 ${titles.length}개`);
const bot = read('out', 'robots.txt'); same(/^Allow: \/$/m.test(bot) && read('app', 'robots.ts').includes("allow: '/'") && !/Disallow/i.test(bot) && !titles.some(([p]) => /noindex/.test(page(p!))), '검색을 막은 데가 있다');

// 원본 링크가 든 HTML과 그 수
const plain = (h: string) => flat(h).replace(/<(span|svg)[^>]*>.*?<\/\1>/gs, '').replace(/ (?:target|rel|title|aria-label|class)="[^"]*"/g, '').replace(/<!-- -->/g, '').replace(/<i>[^<]*<\/i>/g, '').replace(/\u00a0|&nbsp;/g, ' ').replace(/dateTime=/g, 'datetime=');
const row = /```html\n([\s\S]*?)\n```/.exec(md)?.[1] ?? '', first = page('/'), count = (first.match(/href="https:\/\/www\.genrank\.com\//g) ?? []).length;
same(row.includes('www.genrank.com/ko-kr/e/') && plain(first).includes(row), 'README에 옮긴 HTML이 첫 화면에 없다');
for (const m of md.matchAll(/첫 화면에(?:만)? (\d+)개/g)) same(+m[1]! === count, `첫 화면의 원본 링크는 ${count}개인데 README에는 ${m[1]}개`);
const all = readJson<{ pages: number; links: number }>(join(RAW, 'links.json'));                  // 사이트 전체의 수는 그 주의 자료로 센 것이라, 주가 바뀌면 보지 않는다
if (md.includes(`${site.week} 측정`)) same(md.includes(`${fmt(all.pages)}쪽의 링크 ${fmt(all.links)}개`), `사이트 전체의 원본 링크는 ${fmt(all.pages)}쪽의 ${fmt(all.links)}개다`);
seen.push(`원본 링크 ${count}개와 ${fmt(all.links)}개`);

// 그 주의 숫자. 새 측정이 들어와 주가 바뀌었으면 글이 그 주의 값이라고 밝힌 날짜만 본다
const ten = ['한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'][Math.round((f.seoul.near / f.seoul.placed) * 10) - 1];
if (md.includes(`${site.week} 측정`)) for (const [what, v] of Object.entries({ '이번 주 딱지 값': bigWon(f.bill!.most), '받은 답': `${fmt(f.answers)}편`, '주차를 말한 답': `${fmt(f.park)}편`, '금지를 말한 답': `${fmt(f.ban)}편`, '서울에서 위치를 정한 가게': `${fmt(f.seoul.placed)}곳`, '서울에서 앞에 구역이 있는 가게': `${fmt(f.seoul.near)}곳`, '앞에 구역이 있는 가게': `${fmt(f.near)}곳`, '열 곳 중': `열 곳 중 ${ten} 곳` })) same(md.includes(v), `${what}: 사이트는 ${v}`);
else console.log(`- README의 숫자는 지난 주의 것이다. 사이트는 ${site.week} 측정`);

// 쪽의 수. 지은 결과에서 센다
if (md.includes(`${site.week} 측정`)) for (const [what, p] of [['가게', 'e'], ['카테고리', 'c'], ['질문', 'q']] as const) { const n = readdirSync(join(ROOT, 'out', p), { withFileTypes: true }).filter(d => d.isDirectory()).length; same(md.includes(`${what} ${fmt(n)}쪽(\`/${p}/…\`)`), `${what} 쪽은 ${fmt(n)}쪽이다`); }

// 아이폰과 안드로이드에서 열어 본 기록, 파일로 가는 링크
const phones = read('docs', 'phones.md'), named = /(아이폰 \d+) 사파리와 (안드로이드 \d+) 크롬/.exec(md);
if (md.includes('접근성·권장 사항·검색 모두 100')) for (const k of ['첫 화면', '가게', '질문']) same(phones.includes(`| ${k} | 100 | 100 | 100 |`), `${k}의 Lighthouse 점수가 100이 아니다`);
same(!!named && phones.includes(named[1]!.replace('아이폰', 'iPhone')) && phones.includes(named[2]!), 'README의 휴대폰 이름이 docs/phones.md 와 다르다');
const links = [...files.values(), ...[...md.matchAll(/\]\((?!https?:|#)([^)\s]+)\)/g)].map(m => flat(m[1]!)), ...[doc, phones, read('docs', 'phone.md')].flatMap(x => [...x.matchAll(/\]\((?!https?:|#)([^)\s]+)\)/g)]).map(m => join('docs', flat(m[1]!)))];
for (const l of links) same(existsSync(join(ROOT, l.split('#')[0]!)), `없는 파일로 가는 링크: ${l}`);
for (const [, ref] of md.matchAll(/\]\[(\w+)\]/g)) same(files.has(ref!) || refs.has(ref!), `주소가 없는 링크: [${ref}]`);
seen.push(`파일 링크 ${links.length}개`);

console.log(`- README를 사이트와 맞춰 봤다: ${seen.join(', ')}`);
if (bad.length) { console.log(`- 어긋난 곳 ${bad.length}건`); bad.slice(0, 30).forEach(b => console.log(`  - ${b}`)); process.exit(1); }
console.log('- README의 값이 모두 사이트와 같다');
