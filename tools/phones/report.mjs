// Release phones 에서 받은 결과(아이폰, 안드로이드, Lighthouse)로 docs/phones.md 와 docs/phones.png 를 쓴다.
// NOTE=그림 밑에 적을 말(아이폰과 안드로이드를 다른 때에 찍었을 때), GPU=no(Lighthouse를 그래픽 장치가 없는 컴퓨터에서 쟀을 때)
// 쓰는 법: node tools/phones/report.mjs <결과 폴더>      브라우저는 컴퓨터에 깔린 크롬, 다른 자리에 있으면 CHROME=/크롬/실행/파일
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const ROOT = join(import.meta.dirname, '..', '..'), DIR = resolve(process.argv[2]), read = f => JSON.parse(readFileSync(join(DIR, f), 'utf8'));
const shotOf = f => [`${f}-2r.png`, `${f}.png`].map(n => join(DIR, n)).find(existsSync);      // 그래픽 장치가 없는 맥은 첫 사진에 검은 띠를 남길 때가 있다. 세 번 다시 그리게 한 마지막 사진이 있으면 그것을 쓴다
const i = read('iphone.json'), a = read('android.json'), l = read('lighthouse.json'), all = Object.values;
const won = all(a.slaps).find(s => s.back), weak = all(a.slaps).find(s => !s.back), NAME = { home: '첫 화면', turn: '넘긴 딱지', sent: '받은 딱지', store: '가게', search: '찾기', saved: '내 딱지', question: '질문' };
const ua = s => /(?:Version|Chrome)\/([\d.]+)/.exec(s)[1], sum = (d, f) => all(d.pages).reduce((n, p) => n + f(p), 0), worst = d => Math.max(...all(d.pages).map(p => p.over));
if (!i.pages.turn?.back || i.prompt || !won || !weak || worst(i) > 0 || worst(a) > 0 || sum(i, p => p.small.length) || sum(a, p => p.small.length)) throw new Error('어긋난 것이 있다. 결과를 먼저 본다');
const words = d => all(d.lines ?? {}).reduce((n, p) => n + p.words, 0), broken = d => [...all(d.lines ?? {}).flatMap(p => p.bad), ...(d.bubbles ?? []).flatMap(b => b.bad.map(x => `${b.text}: ${x}`))];
if (!i.lines || !a.lines || broken(i).length || broken(a).length) throw new Error(`깨진 글자가 있다: ${JSON.stringify([broken(i), broken(a)])}`);
const hid = Object.entries(a.front ?? { '': '기록 없음' }).filter(([k, top]) => !top.startsWith(k.startsWith('big-') ? 'org.chromium.webview_shell' : 'com.android.chrome')); if (hid.length) throw new Error(`다른 창이 가린 화면이 있다: ${JSON.stringify(hid)}`);
if (!weak.tell) throw new Error('약하게 친 것이 센서에 잡히지 않았다. 다시 돌린다');
const torn = (open, sheet) => (!open ? '확인 못 함' : sheet ? '뜯기고, 보내기 창이 뜸' : '당기는 만큼 벌어짐. 놓은 뒤는 확인 못 함');                     // 본 데까지만 적는다
const apple = t => (!t?.shared?.length || !t.low ? torn(t?.pull >= 0.99 || t?.shared?.length, t?.shared?.length && !t.shared.some(s => /NotAllowed/.test(s))) : `뜯기고, 뜯은 조각을 든 창이 뜸${t.tapped?.includes('보냄') ? '. 거기서 누르니 사파리가 막지 않고 보냄으로 끝남' : ''}`);
const big = a.big && all(a.big.pages), grown = big && Math.min(...big.filter(p => p.grown).map(p => p.grown)); if (big && (big.some(p => p.bad.length || p.over > 0 || p.small?.length) || grown < 1.25)) throw new Error(`글자를 키운 화면에 어긋난 것이 있다: ${JSON.stringify(a.big)}`);
const perf = l.filter(r => ['첫 화면', '가게'].includes(r.name)).flatMap(r => r.all);
const md = `# 아이폰과 안드로이드에서 열어 본 기록

배포한 주소를 그대로 열어 찍고, 누르고, 잰 값입니다. 도구는 [\`tools/phones/\`](../tools/phones)에 있고 GitHub Actions에서 돕니다(\`lab\` 가지의 \`phones.yml\`). 손에 쥔 기기가 아니라 애플과 구글이 주는 시뮬레이터이고, 운영체제와 브라우저는 진짜입니다.

![아이폰 사파리와 안드로이드 크롬에서 연 화면](phones.png)
${process.env.NOTE ? `\n${process.env.NOTE}\n` : ''}
| | 아이폰 | 안드로이드 |
| --- | --- | --- |
| 기기 | ${i.phone} 시뮬레이터 | Pixel 7 크기의 에뮬레이터 |
| 운영체제와 브라우저 | iOS ${i.ios}, 사파리 ${ua(i.pages.home.ua)} | 안드로이드 ${a.android}, 크롬 ${a.chrome.split('.')[0]} |
| 화면 | ${i.pages.home.w}×${i.pages.home.h}px | ${a.pages.home.w}×${a.pages.home.h}px |
| 본 화면 | ${Object.keys(i.pages).map(k => NAME[k]).join(', ')} | ${Object.keys(a.pages).map(k => NAME[k]).join(', ')} |
| 가로 넘침 | ${worst(i)}px | ${worst(a)}px |
| 누르는 칸 가운데 44px보다 작은 것 | ${sum(i, p => p.taps)}개 가운데 ${sum(i, p => p.small.length)}개 | ${sum(a, p => p.taps)}개 가운데 ${sum(a, p => p.small.length)}개 |
| 잘리거나 겹치거나 틀 밖으로 나가거나 세로로 선 글줄 | ${words(i).toLocaleString()}줄 가운데 0줄 | ${words(a).toLocaleString()}줄 가운데 0줄 |
| 지도를 눌러 차를 옮겼을 때 차 위의 말 | ${i.bubbles.filter(b => b.text).length}번 모두 한 줄 | ${a.bubbles.filter(b => b.text).length}번 모두 한 줄 |
| [딱지 넘기기]를 눌러 넘기기 | 됨 | 됨 |
| 딱지를 손가락으로 당겨 뜯기 | ${apple(i.tear)} | ${torn(a.tear?.pull === '1', /intentresolver/.test(a.tear?.sheet ?? ''))} |

${big ? `## 글자를 크게 해 둔 휴대폰

메신저에서 링크를 누르면 그 앱 안의 브라우저(WebView)가 열리고, 이 브라우저는 휴대폰에 정해 둔 글자 크기를 따라 글자만 키웁니다. 안드로이드의 글자 크기를 ${a.big.scale}배로 바꾸고 WebView ${a.big.app?.split('.')[0] ?? ''}로 열었더니 글자가 실제로 ${grown}배 커졌습니다. ${big.length}개 화면의 글줄 ${big.reduce((n, p) => n + p.words, 0).toLocaleString()}줄 가운데 잘리거나 겹치거나 틀 밖으로 나가거나 세로로 선 것은 0줄, 가로 넘침은 0px이었습니다.

` : ''}## 내려쳐 보기

안드로이드 에뮬레이터의 가속도 센서에, 휴대폰을 50도로 쥐고 아래로 내렸다가 딱 멈출 때의 값을 100분의 1초마다 넣었습니다. 값은 안드로이드의 센서 장치와 크롬을 거쳐 사이트로 들어옵니다. 8만 원 딱지는 초속 1.4m로 쳐야 넘어갑니다.

| 넣은 빠르기 | 화면에 나온 말 | 딱지 |
| --- | --- | --- |
| 초속 ${weak.speed}m | "${weak.tell}" | 그대로 |
| 초속 ${won.speed}m | "${won.said.split(' · ')[0]}" | 넘어감 |

가게 화면의 [입체로 보기]를 누르고 휴대폰을 17도에서 ${a.tilt[1]}도까지 세우니 지도 속 골목도 따라 일어섰습니다. 아이폰 시뮬레이터에는 움직임 센서가 없어 내려치기와 세우기는 안드로이드에서만 봤습니다.

## 구글 Lighthouse의 휴대폰 기준

느린 4G와 4분의 1 빠르기의 CPU를 흉내 내어 쪽마다 세 번 재고 가운데 값을 적었습니다(Lighthouse ${l[0].version}, ${l[0].at.slice(0, 10)}).

| 화면 | 접근성 | 권장 사항 | 검색 | 성능 (세 번) | 첫 글자 | 가장 큰 글자 | 밀림 |
| --- | --- | --- | --- | --- | --- | --- | --- |
${l.map(r => `| ${r.name} | ${r['접근성']} | ${r['권장 사항']} | ${r['검색']} | ${r['성능']} (${r.all.join(', ')}) | ${r.FCP.replace(/\s?s$/, '초')} | ${r.LCP.replace(/\s?s$/, '초')} | ${r.CLS} |`).join('\n')}

글은 어느 화면이나 1초 안팎에 나오고 지도는 그 뒤에 얹습니다. ${process.env.GPU === 'no' ? '이번에는 그래픽 장치가 없는 컴퓨터에서 재어 지도를 그리는 시간이 빠져 있습니다. 성능은 실제 휴대폰보다 높게 나온 값이라 참고만 하고, README에는 앞의 세 점수와 첫 화면의 글이 나오는 때, 밀림만 적습니다.' : `성능은 지도를 그리는 첫 화면과 가게 화면에서 낮고, 재는 컴퓨터에 따라 크게 달라집니다(이번에도 ${Math.min(...perf)}에서 ${Math.max(...perf)}까지). 그래픽 장치가 없는 곳에서는 지도가 뜨지 않아 첫 화면도 99가 나오지만 그 값은 쓰지 않았습니다.`}
`;
writeFileSync(join(ROOT, 'docs', 'phones.md'), md); console.log(md);

// 그림: 아이폰 첫 화면과 사과받기 창, 안드로이드에서 손가락으로 당긴 딱지, 아이폰에서 받은 딱지, 안드로이드에서 쳐서 넘긴 딱지. 안드로이드의 상태 표시줄은 뺀다
const pic = f => `<i class="${f.split('-')[0]}"><img src="data:image/png;base64,${readFileSync(shotOf(f)).toString('base64')}"></i>`, W = 1960, H = 800;
const html = `<!doctype html><meta charset="utf-8"><style>*{margin:0;box-sizing:border-box}body{width:${W}px;height:${H}px;background:#f3f4f6;display:flex;align-items:center;justify-content:center;gap:30px}
i{display:block;width:350px;height:718px;border-radius:40px;border:7px solid #0e0e10;overflow:hidden;background:#fff;box-shadow:0 20px 50px rgba(14,14,16,.13)}img{display:block;width:336px}.android img{margin-top:-42px}</style>
${['iphone-open', 'iphone-ai', 'android-tear', 'iphone-opensent', 'android-slap'].map(pic).join('')}`;
const b = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }) }), p = await b.newPage({ viewport: { width: W, height: H } });
const draw = async (page, body, path) => { await page.setContent(body); await page.evaluate(() => Promise.all([...document.images].map(x => x.decode()))); await page.screenshot({ path: join(ROOT, 'docs', path) }); };
await draw(p, html, 'phones.png');

// README의 그림: 아이폰 사파리에서 찍은 세 장(첫 화면, AI에게 사과받기, 넘긴 딱지). 주소 막대부터 아래는 잘라 낸다. 한 장씩은 docs/screens/ 에 둔다
const THREE = [['first', 'iphone-open', '첫 화면'], ['ai', 'iphone-ai', 'AI에게 사과받기'], ['turn', 'iphone-turn', '넘긴 딱지']], src = f => `data:image/png;base64,${readFileSync(shotOf(f)).toString('base64')}`;
const font = readFileSync(join(ROOT, 'node_modules', 'pretendard', 'dist', 'web', 'variable', 'woff2', 'PretendardVariable.woff2')).toString('base64');
const three = await b.newPage({ viewport: { width: 1240, height: 758 }, deviceScaleFactor: 1.7 }), one = await b.newPage({ viewport: { width: 402, height: 874 } });
await draw(three, `<!doctype html><meta charset="utf-8"><style>@font-face{font-family:P;src:url(data:font/woff2;base64,${font});font-weight:45 920}*{margin:0;box-sizing:border-box}body{width:1240px;height:758px;background:#f3f4f6;display:flex;justify-content:center;gap:44px;padding-top:28px;font:600 18px P;color:#0e0e10;text-align:center}
i{display:block;width:348px;height:667px;margin-bottom:18px;border-radius:40px 40px 0 0;border:6px solid #0e0e10;border-bottom:0;overflow:hidden;background:#fff}img{display:block;width:336px}</style>${THREE.map(([, f, say]) => `<div><i><img src="${src(f)}"></i>${say}</div>`).join('')}`, 'screens.png');
for (const [name, f] of [...THREE, ['tear', 'iphone-tear'], ['piece', 'iphone-tear-sheet'], ['sent', 'iphone-opensent']]) await draw(one, `<!doctype html><style>*{margin:0}img{display:block;width:402px}</style><img src="${src(f)}">`, join('screens', `${name}.png`));
await b.close();
