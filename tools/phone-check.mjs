// 여섯 폭(320, 360, 390, 430, 768, 1280px)에서 아홉 화면을 실제로 열어 재고, 하나라도 어긋나면 실패한다.
//   가로 넘침 0px · 단추와 누르는 줄 44px 이상 · 입력 글자 16px 이상 · 그려진 글자가 정해 둔 여섯 크기뿐 · 글자와 바탕의 대비 4.5:1 이상 · 화면 오류 0개
//   그려진 색이 app/globals.css 맨 위에 이름 붙인 색뿐인지, 흔한 모양(그러데이션, 이모지, 유리 효과, 한쪽 색 띠, 카드 격자)이 하나도 없는지도 화면의 요소를 모두 훑어 센다.
//   글줄도 본다: 상자 끝에서 잘린 글자, 서로 겹친 글자, 한두 글자만 남은 마지막 줄, 줄 끝에서 갈라진 금액과 날짜, 괄호 뒤에서 떨어진 조사가 하나라도 있으면 실패한다. 접어 둔 글도 모두 펴서 본다.
//   지도도 본다: 길만 그린 시험용 지도(?demo=roads)에서 차를 여기저기 옮겨, 말풍선의 글자가 한 줄로 제 틀 안에 들고 지도 끝이나 단추, 딱지에 가리지 않는지 본다.
//   열자마자 답부터 보이는지도 본다: 화면을 덮는 창이나 위치·알림을 묻는 일이 하나라도 있으면 실패한다.
//   첫 화면에서는 위에서 몇 px에 무엇이 오는지도 재고, 딱지 넘기기, 내 딱지로 모으기, 시간 바꾸기, 지도 실패 안내가 되는지 눌러 본다.
//   손가락으로 딱지를 옆으로 당겨, 조금 당기면 도로 붙고 다 당기면 뜯겨 보내기 창이 뜨는지 본다.
//   휴대폰의 움직임 센서 값을 흉내 내어 넣고, 내려칠 때만 딱지가 넘어가는지도 본다. 실제 휴대폰을 친 것은 아니다.
// 쓰는 법: npm run check:phone [-- --write]       (빌드한 뒤에 돌린다. --write 를 붙이면 docs/phone.md 를 새로 쓴다)
//          npm run check:phone -- --map          (지도까지 뜨는 곳에서: 차가 달려와 서고 딱지가 붙는지도 본다)
// 브라우저는 컴퓨터에 깔린 크롬을 쓴다. 다른 자리에 있으면 CHROME=/크롬/실행/파일 로 알려 준다.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { measure } from './measure.mjs';

const ROOT = join(import.meta.dirname, '..'), BASE = process.env.BASE_PATH || '', PORT = 4177, SITE = `http://localhost:${PORT}${BASE}`;
const site = JSON.parse(readFileSync(join(ROOT, 'raw', 'site', 'pages.json'), 'utf8')), one = site.stores[site.front.slug];
const WIDTHS = [320, 360, 390, 430, 768, 1280], write = process.argv.includes('--write'), withMap = process.argv.includes('--map');
const PAGES = [['첫 화면', '/'], ['가게', `/e/${encodeURIComponent(site.front.slug)}/`], ['받은 딱지', `/e/${encodeURIComponent(site.front.slug)}/?sent=1`], ['동네 목록', '/r/seoul-jung/'], ['찾기', '/search/?q=' + encodeURIComponent('을지로')], ['내 딱지', '/saved/'], ['이번 주', `/w/${site.week}/`], ['질문', '/q/places-dining--seoul-seocho/'], ['안내', '/method/']];
const bad = [], rows = [], css = readFileSync(join(ROOT, 'app', 'globals.css'), 'utf8'), INKS = new Set(['#ffffff', ...[...css.matchAll(/--[\w-]+: (#[0-9a-f]{6})\b/gi)].map(m => m[1].toLowerCase())]);      // 이름 붙인 색과 흰 바탕

const server = spawn(process.execPath, [join(ROOT, 'tools', 'serve-out.mjs'), String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] });
process.on('exit', () => server.kill());
await new Promise(ok => server.stdout.once('data', ok));
const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }), args: ['--no-proxy-server', '--host-resolver-rules=MAP chatgpt.com ~NOTFOUND, MAP claude.ai ~NOTFOUND, MAP gemini.google.com ~NOTFOUND', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--font-render-hinting=none'] });

for (const w of WIDTHS) for (const [title, path] of PAGES) {
  const phone = w < 700, ctx = await browser.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: 2, isMobile: phone, hasTouch: phone, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }), page = await ctx.newPage(), errs = [];
  await page.addInitScript(() => {                                                          // 열자마자 묻는 일을 센다
    window.asked = []; for (const k of ['alert', 'confirm', 'prompt']) window[k] = () => { window.asked.push(k); return null; };
    for (const k of ['getCurrentPosition', 'watchPosition']) Geolocation.prototype[k] = () => { window.asked.push('위치'); return 0; };
    if (window.Notification) Notification.requestPermission = async () => { window.asked.push('알림'); return 'denied'; };
  });
  page.on('pageerror', e => errs.push(String(e).slice(0, 160)));
  await page.goto(SITE + path, { waitUntil: 'load' }); await page.waitForTimeout(1500);
  await page.evaluate(() => { document.querySelectorAll('details').forEach(d => { d.open = true; }); document.querySelectorAll('.fold-body[hidden]').forEach(d => { d.hidden = false; }); });                // 접어 둔 글까지 펴서 잰다
  await page.waitForTimeout(150);
  const m = await page.evaluate(measure), at = `${title} ${w}px`;
  if (m.over > 0) bad.push(`${at}: 가로로 ${m.over}px 넘친다`);
  if (m.small.length) bad.push(`${at}: 44px보다 작은 누르는 칸 ${m.small.slice(0, 4).join(', ')}`);
  if (m.inputs.some(x => x < 16)) bad.push(`${at}: 입력 글자가 ${Math.min(...m.inputs)}px`);
  for (const [px, what] of Object.entries(m.sizes)) if (![42, w < 360 ? 24 : w < 430 ? 27 : 30, 20, 16, 14, 12].includes(+px)) bad.push(`${at}: 정하지 않은 글자 크기 ${px}px (${what})`);
  if (m.low < 4.5) bad.push(`${at}: 대비 ${m.low}:1 (${m.lowAt})`);
  for (const [k, c] of Object.entries(m.common)) if (c) bad.push(`${at}: ${k} ${c}곳`);
  for (const [k, v] of Object.entries(m.lines)) if (v.length) bad.push(`${at}: ${k} ${v.length}곳 (${v.slice(0, 2).join(', ')})`);
  if (m.asks.length) bad.push(`${at}: 열자마자 묻는 것 ${m.asks.join(', ')}`);
  for (const [ink, what] of Object.entries(m.inks)) if (!INKS.has(ink)) bad.push(`${at}: 이름 없는 색 ${ink} (${what})`);
  if (errs.length) bad.push(`${at}: 화면 오류 ${errs[0]}`);
  rows.push({ w, title, ...m, errs: errs.length });
  await ctx.close();
}

const sight = await (async () => {                                                          // 자가 눈이 멀지 않았는지: 일부러 망친 쪽에서는 글줄의 여덟 가지를 모두 찾아내야 한다. 글꼴의 폭에 기대지 않게 틀을 아주 좁힌다
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await p.setContent('<body style="font:16px/1.5 sans-serif"><p style="width:60px;overflow:hidden;white-space:nowrap">끝이 잘려 나간 긴 이름</p><p style="height:24px">밑에 깔린 글<span style="position:absolute;left:8px;top:58px">위에 얹힌 글</span></p><p>앞줄<br>끝</p><p style="width:2px;word-break:keep-all">딱지 4만 원</p><p style="width:2px;word-break:keep-all">네 곳(28%)<wbr>은</p><p style="width:2px;word-break:keep-all">중구 · 소방시설</p><p style="width:14px;word-break:break-all">세로로</p><p><b style="display:inline-block;width:40px;background:#eee;white-space:nowrap">틀보다 긴 이름표</b></p>');
  const m = await p.evaluate(measure); await p.close(); const blind = Object.keys(m.lines).filter(k => !m.lines[k].length); if (blind.length) console.log(`- 자가 못 찾은 것: ${blind.join(', ')}`); return !blind.length;
})();

// 글자를 크게 해 둔 휴대폰: 카카오톡 같은 앱 안에서 열면 휴대폰의 글자 크기 설정을 따라 글자만 커진다. 360px에서 1.15배, 1.3배로 키워 아홉 화면을 본다.
//   화면을 확대해 두면 폭이 좁아진다. 280px에서도 본다. 줄이 늘어나는 것은 괜찮고, 잘리거나 겹치거나 틀 밖으로 나가거나 세로로 서면 안 된다
const big = { times: [1.15, 1.3], slim: 280, seen: 0, bad: [] };
for (const [w, k] of [...big.times.map(k => [360, k]), [big.slim, 1]]) for (const [title, path] of PAGES) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 740 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }), page = await ctx.newPage();
  await page.goto(SITE + path, { waitUntil: 'load' }); await page.waitForTimeout(900);
  await page.evaluate(k => {
    document.querySelectorAll('details').forEach(d => { d.open = true; }); document.querySelectorAll('.fold-body[hidden]').forEach(d => { d.hidden = false; }); if (k === 1) return;
    const all = [...document.body.querySelectorAll('*')].filter(x => !x.closest('svg,script,style')), was = all.map(x => parseFloat(getComputedStyle(x).fontSize)); all.forEach((x, i) => x.style.setProperty('font-size', `${was[i] * k}px`, 'important'));
    document.head.append(Object.assign(document.createElement('style'), { textContent: `[data-cut] .tk-l::after, [data-cut] .tk-teeth, .what::before { font-size: ${12 * k}px !important; }` }));
  }, k);
  await page.waitForTimeout(250); const m = await page.evaluate(measure), out = ['잘린 글자', '겹친 글자', '틀 밖으로 나간 글자', '한 글자씩 세로로 선 글'].flatMap(t => m.lines[t].map(x => `${t} ${x}`)); if (m.over > 0) out.push(`가로로 ${m.over}px 넘친다`);
  big.seen++; for (const o of out) big.bad.push(`${title} ${w}px ${k}배: ${o}`); await ctx.close();
}
bad.push(...big.bad);

// 첫 화면 390x844: 위에서부터 무엇이 몇 px에 오는가
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }), page = await ctx.newPage();
await page.goto(SITE + '/', { waitUntil: 'load' }); await page.addStyleTag({ content: '.net-fail { display: none !important; }' }); await page.waitForTimeout(1200);      // 지도를 못 받는 컴퓨터에서 재도 그 알림에 자리가 밀리지 않게 한다
const layout = await page.evaluate(() => { for (const a of document.getAnimations()) try { a.finish(); } catch { /* 끝이 없는 움직임은 그대로 둔다 */ }      // 딱지가 슬쩍 벌어지는 중에 재면 단추가 기운 만큼 크게 재진다
  const hex = c => { const m = c.match(/[\d.]+/g)?.map(Number) ?? []; return m[3] === 0 ? '' : '#' + m.slice(0, 3).map(x => Math.round(x).toString(16).padStart(2, '0')).join(''); }, face = el => el.querySelector('.tk-front') ?? (el.matches('.tk-turn') ? el.firstElementChild : el); return [['제목 두 줄', '.tdy-h'], ['설명 한 줄', '.tdy-sub'], ['GenRank.com 원본 링크', '.tdy-sub + .tdy-src a'], ['지도', '.tdy-map'], ['가는 때 단추', '.tdy-map .chip'], ['딱지 한 장', '.tdy .tk'], ['딱지에 적힌 값', '.tk-front .tk-stub b'], ['받는 이', '.tk-front .tk-to'], ['[딱지 넘기기]', '.tk-front .tk-turn'], ['지도의 색 풀이', '.tdy .legend'], ['뜯으면, 넘기면 어떻게 되는지', '.tdy-next'], ['[친구에게 보내기]', '.tdy-do .btn:not(.soft)'], ['[AI에게 사과받기]', '.tdy-do .soft'], ['먼저 받은 AI의 답', '.tdy-again'], ['[약속에 담기]', '.tdy-keep'], ['가게를 넣는 칸', '.ask .search'], ['이번 주 딱지 값', '.wk'], ['AI가 말하지 않은 것', '.find'], ['다시 열 때', '.again']]
  .map(([name, q]) => { const el = document.querySelector(q), r = el.getBoundingClientRect(), s = getComputedStyle(face(el)); return { name, top: Math.round(r.top + scrollY), left: Math.round(r.left), h: Math.round(r.height), w: Math.round(r.width), font: `${parseFloat(s.fontSize)}px ${s.fontWeight}`, color: hex(s.color), back: hex(s.backgroundColor) || (name === '딱지 한 장' ? s.getPropertyValue('--paper').trim() : '') }; }); });
const foot = layout.find(o => o.name === '[친구에게 보내기]');
if (foot.top + foot.h > 844) bad.push(`첫 화면 390px: 할 일 단추가 첫 화면 밖에 있다 (${foot.top + foot.h}px)`);

// 움직임의 빠르기: 검은 단추를 누른 채 잰 눌리는 시간과, 딱지가 넘어가는 시간. 누른 손가락은 단추 밖에서 떼어 화면이 넘어가지 않게 한다
const pace = q => page.evaluate(s => parseFloat(getComputedStyle(document.querySelector(s)).transitionDuration), q), motion = { flip: await pace('.tdy .tk-in') };
await page.mouse.move(foot.left + foot.w / 2, foot.top + foot.h / 2); await page.mouse.down(); motion.press = await pace('.tdy-do .btn:not(.soft)'); await page.mouse.move(4, 4); await page.mouse.up();
if (!(motion.press <= 0.1 && motion.flip > 0.2 && motion.flip < 0.8)) bad.push(`움직임의 빠르기가 다르다: 눌림 ${motion.press}초, 넘김 ${motion.flip}초`);

// 눌러 보기
const tried = [], fits = [], check = (what, ok) => { tried.push([what, ok]); if (!ok) bad.push(`안 된다: ${what}`); };
check('일부러 망친 쪽에서 글줄의 여덟 가지를 모두 찾아내기', sight);
check(`글자를 ${big.times.join('배, ')}배로 키운 휴대폰과 ${big.slim}px까지 좁힌 화면에서도 아홉 화면에 잘리거나 겹치거나 틀 밖으로 나간 글자가 없기`, !big.bad.length && big.seen === PAGES.length * (big.times.length + 1));
const text = q => page.locator(q).first().innerText();
const go = () => page.locator('.tdy-do').innerText(), hides = await page.locator('.tk-back').count() === 0 && !/길찾기/.test(await go());
await page.locator('.tk-front .tk-turn').click(); await page.waitForTimeout(900);
check('[딱지 넘기기]를 눌러 넘기기', await page.locator('.tk.back').count() === 1 && await page.locator('.tk-back[aria-hidden="false"]').count() === 1);
const turned = await text('.tk-back'), fee = one.lots.map(l => l.fee).filter(f => f !== null && turned.includes(`${f.toLocaleString()}원`));
check('넘기기 전에는 얼마로 바뀌는지 안 보이고, 넘기면 2시간 요금과 걷는 시간, [여기로 길찾기]가 나오기', hides && fee.length > 0 && /걸어서 \d+분/.test(turned) && /친구에게 보내기[\s\S]*여기로 길찾기/.test(await go()));
check('넘기면 제목도 댈 곳과 덜 내는 돈으로 바뀌기', /에 대면\n.*원 덜 내요$/.test((await text('.tdy-h')).trim()));
check('넘기면 내 딱지가 되고 오른쪽 위에 모은 장수가 나오기', (await text('.tdy-next')).trim() === '내 딱지가 됐어요 · 모두 1장' && (await text('.top .mine')).trim() === '내 딱지 1장');
await page.locator('.tdy-map .chip').first().click(); await page.waitForTimeout(400);
await page.locator('.low-quick .pill').nth(2).click(); await page.waitForTimeout(300);
const chosen = await text('.low-sum b'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
check('시간을 바꾸면 딱지와 지도의 시간이 바뀌기', (await text('.tdy-map .chip')).trim() === chosen.trim());
await page.goto(SITE + '/saved/', { waitUntil: 'load' }); await page.waitForTimeout(600);
check('모은 딱지가 [내 딱지] 화면에 가게 이름과 함께 있기', (await text('main')).includes(one.name) && (await text('main')).includes('넘긴 딱지 1장'));
const hood = site.regions.find(r => r.slug === 'seoul-jung'), picks = JSON.parse(readFileSync(join(ROOT, 'out', 'data', 'today.json'), 'utf8')).hoods[hood.slug].map(x => site.stores[x].name);
await page.goto(SITE + `/r/${hood.slug}/`, { waitUntil: 'load' }); await page.locator('.hood').click(); await page.waitForTimeout(200);
await page.goto(SITE + '/', { waitUntil: 'load' }); await page.waitForFunction(() => /의 오늘 딱지예요/.test(document.querySelector('.tdy-sub')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => undefined);
check('동네를 고르면 첫 화면에 그 동네의 오늘 딱지가 붙기', (await text('.tdy-sub')).includes('중구의 오늘 딱지예요') && picks.includes((await text('.tdy-h')).replace(/^AI가 추천한 /, '').split('\n')[0].replace(/ 앞에$/, '').trim()));
await page.evaluate(() => localStorage.clear());
await page.goto(SITE + '/?demo=nomap', { waitUntil: 'load' }); await page.waitForTimeout(900);
check('지도를 못 받았을 때 안내와 [다시 불러오기]', (await text('.net-fail')).includes('지도를 불러오지 못했어요') && await page.locator('.net-fail .pill').isVisible() && await page.locator('.tk-front').isVisible());
await page.goto(SITE + '/?demo=stale', { waitUntil: 'load' }); await page.waitForTimeout(600);
check('새 측정을 못 받았을 때 지난 답을 보여 준다고 알리기', await page.locator('.old:not([hidden])').count() === 1 && (await text('.old:not([hidden])')).includes('새 측정을 아직 받지 못했어요'));
await page.goto(SITE + '/?e=' + encodeURIComponent('없는가게-seoul-jung'), { waitUntil: 'load' }); await page.locator('.old:not([hidden])').waitFor({ timeout: 15000 }).catch(() => undefined);
check('이번 주 자료에 없는 가게로 열면 알리고 오늘의 가게를 보여 주기', (await text('.old:not([hidden])')).includes('찾지 못했어요') && (await text('.tdy-h')).includes(one.name));
await page.goto(SITE + '/search/?q=' + encodeURIComponent('없는가게이름'), { waitUntil: 'load' });
await page.waitForFunction(() => /‘없는가게이름’ 가게를 찾지 못했어요/.test(document.querySelector('.results')?.textContent ?? ''), null, { timeout: 20000 }).catch(() => undefined);      // 찾기 전의 화면에도 '위치를 찾지 못했어요'가 숨어 있어 가게 이름까지 본다
check('못 찾았을 때 안내', (await text('.results')).includes('‘없는가게이름’ 가게를 찾지 못했어요'));

await page.goto(SITE + '/q/places-dining--seoul-seocho/', { waitUntil: 'load' }); await page.getByRole('button', { name: '주차장 싼 순' }).click(); await page.waitForTimeout(200);
const fees = (await page.locator('.rows .row-end b').allInnerTexts()).map(t => t.replace(/[^\d]/g, '')).filter(Boolean).map(Number);
check('목록을 주차장 싼 순으로 늘어놓기', fees.length > 5 && fees.every((f, i) => !i || f >= fees[i - 1]));
// 주소창 때문에 화면이 낮은 휴대폰: 첫 화면은 [친구에게 보내기]와 [AI에게 사과받기]까지(700px가 넘으면 그 아래 먼저 받은 AI의 답 한 줄까지), 가게 화면은 딱지까지 아래의 단추 줄에 가리지 않고 한 화면에 들어온다
for (const [w, h] of [[360, 640], [375, 667], [390, 664], [402, 714], [412, 783], [390, 844]]) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }), p = await c.newPage(), edge = q => p.evaluate(q => document.querySelector(q)?.getBoundingClientRect().bottom ?? 1e4, q);
  await p.goto(SITE + '/', { waitUntil: 'load' }); await p.addStyleTag({ content: '.net-fail { display: none !important; }' }); await p.waitForTimeout(500); const send = await edge('.tdy-do .btn:not(.soft)'), again = await edge('.tdy-again');
  await p.goto(SITE + `/e/${encodeURIComponent(site.front.slug)}/`, { waitUntil: 'load' }); await p.addStyleTag({ content: '.net-fail { display: none !important; }' }); await p.waitForTimeout(500); const tk = await edge('.tk'), bar = await p.evaluate(() => document.querySelector('.fixed > div').getBoundingClientRect().top), next = await edge('.tdy-next');
  fits.push(`${w}x${h}`); check(`${w}x${h}에서 첫 화면은 보내기 단추까지, 가게 화면은 딱지까지 한 화면에 들어오기`, send <= h && (h < 700 || again <= h) && tk <= bar && (h < 760 || next <= bar));
  await c.close();
}

// 당겨 뜯기: 손가락을 딱지에 대고 옆으로 끈다. 보내기 창은 컴퓨터의 브라우저에 없어서, 불렀는지와 무엇을 넘겼는지를 적어 두는 것으로 바꿔 끼운다
const TUG = { short: 40, far: 120 };
{
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }), p = await c.newPage(), cdp = await c.newCDPSession(p);
  await p.addInitScript(() => { window.sent = []; navigator.share = async d => { if (window.refuse) { window.refuse = false; throw new DOMException('', 'NotAllowedError'); } window.sent.push({ ...d, can: navigator.userActivation.isActive }); }; });
  await p.goto(SITE + '/?demo=nomap', { waitUntil: 'load' }); await p.waitForTimeout(3600);                                     // 차가 서고 딱지가 찍힌 뒤
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }), box = await p.locator('.tk-front .tk-r').boundingBox();
  const drag = async (dx, dy) => { const x = box.x + 60, y = box.y + 60; await touch('touchStart', x, y); for (let i = 1; i <= 12; i++) { await touch('touchMove', x + dx * i / 12, y + dy * i / 12); await p.waitForTimeout(16); } const open = await p.evaluate(() => +getComputedStyle(document.querySelector('.tk-front .tk-r')).getPropertyValue('--pull')); await touch('touchEnd'); await p.waitForTimeout(1700); return open; };
  const sent = () => p.evaluate(() => window.sent), still = async () => await p.locator('.tk.back').count() === 0 && +(await p.evaluate(() => document.querySelector('.tk-front .tk-r').style.getPropertyValue('--pull'))) === 0;
  const half = await drag(TUG.short, 2); check(`딱지를 옆으로 ${TUG.short}px 당기면 점선이 벌어졌다가, 놓으면 도로 붙기`, half > 0.2 && half < 1 && await still() && (await sent()).length === 0);
  const full = await drag(TUG.far, 4), one1 = (await sent())[0]; check(`${TUG.far}px 당겼다 놓으면 딱지가 뜯기고, 친구에게 보내는 창이 받은 딱지의 주소로 뜨기`, full === 1 && await still() && (await sent()).length === 1 && one1.can && /[?&]sent=1&d=\d{4}-\d{2}-\d{2}T\d{2}/.test(one1.url) && one1.text.includes('딱지') && (await p.locator('.tdy-next').innerText()).includes('보냈어요'));
  await p.locator('.tdy-do .btn:not(.soft)').click(); await p.waitForTimeout(1700); check('[친구에게 보내기]를 눌러도 똑같이 뜯겨 보내지기', (await sent()).length === 2 && (await sent())[1].url === one1.url);
  await p.locator('.tk-front .tk-pull').tap(); await p.waitForTimeout(1700); check('딱지 위의 작은 [당겨서 뜯기]를 눌러도 넘어가지 않고 뜯겨 보내지기', (await sent()).length === 3 && (await sent())[2].url === one1.url && await still());
  await p.evaluate(() => { window.refuse = true; }); await drag(TUG.far, 4); const piece = p.locator('.low'), asks = await piece.count() === 1 && (await piece.innerText()).includes('누구에게 보낼까요?') && (await piece.locator('.low-torn').innerText()).includes('딱지');     // 아이폰 사파리는 당긴 손짓만으로는 보내기 창을 띄워 주지 않는다
  if (asks) await piece.locator('.btn').click(); await p.waitForTimeout(600); check('당긴 손짓으로는 보내기 창을 못 띄우는 브라우저에서는 뜯은 조각을 든 창이 올라오고, 한 번 누르면 보내지기', asks && await piece.count() === 0 && (await sent()).length === 4 && (await sent())[3].url === one1.url);
  const top = await p.evaluate(() => scrollY); await drag(3, -160); check('딱지에 손을 대고 위로 밀면 뜯기지 않고 화면이 넘어가기', await p.evaluate(() => scrollY) > top + 40 && (await sent()).length === 4 && await still());
  await c.close();
}

// AI에게 사과받기: 고른 AI의 대화창이 고지서 글을 담은 주소로 새 창에 열리고, 같은 글이 복사되고, 취소해 주면 받는 이에서 빠지는가. 바깥 사이트는 열지 않고 주소만 본다
//   그날의 가게를 추천한 AI가 누구든 되는지 보려고, ChatGPT가 받을 가게와 Gemini만 받을 가게를 자료에서 하나씩 골라 첫 화면에 연다
const inbox = s => { const ids = [...s.qs].sort((a, b) => b.by.length - a.by.length)[0]?.by.filter(b => !b.ban).map(b => b.model) ?? []; return [['openai/', 'ChatGPT'], ['google/', 'Gemini'], ['anthropic/', 'Claude']].filter(([maker]) => ids.some(id => id.startsWith(maker))).map(x => x[1]).join(); };
const billed = Object.values(site.stores).filter(s => s.page && s.place && s.door.amount === 8), withGpt = billed.find(s => inbox(s).startsWith('ChatGPT')), withGemini = billed.find(s => inbox(s) === 'Gemini');
const asking = async (store, act) => {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }), p = await c.newPage(), went = [], tap = q => p.locator(q).first().click(), toNow = async () => (await p.locator('.tk-front .tk-to b').innerText()).trim(), open = async () => { await p.goto(SITE + `/?demo=nomap&e=${encodeURIComponent(store.slug)}`, { waitUntil: 'load' }); await p.waitForFunction(n => document.querySelector('.tdy-h')?.textContent.includes(n), store.name, { timeout: 15000 }); await p.waitForTimeout(500); };
  await c.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: `http://localhost:${PORT}` }); await c.route(/^https:\/\/(chatgpt\.com|claude\.ai|gemini\.google\.com)\//, r => { went.push(r.request().url()); return r.fulfill({ status: 200, contentType: 'text/html', body: 'ok' }); });
  await open(); const to = await toNow(); await tap('.tdy-do .soft'); await p.waitForTimeout(300); const tip = await p.locator('.low-tip').innerText(), box = (await p.locator('.low-cal a').first().innerText()).trim(); await tap('.low-cal a'); await p.waitForTimeout(1200); await p.bringToFront();
  const held = (await p.evaluate(() => navigator.clipboard.readText())).replace(/\r/g, ''), ask = (await p.locator('.low-head h2').innerText()).trim();
  await act({ p, to, tip, box, held, ask, went, tap, toNow, open, said: ['만 원', '사과문', '진짜 고지서는 아니에요', store.name].every(x => held.includes(x)) }); await c.close();
};
await asking(withGpt, async ({ p, to, box, held, ask, went, tap, toNow, open, said }) => {
  const q = went[0] ? new URL(went[0]).searchParams.get('q') : null;
  check('[AI에게 사과받기]에서 고르면 추천한 AI의 대화창이 고지서 글을 담아 새 창에 열리고, 같은 글이 복사되기', /^GPT-/.test(to) && box === 'ChatGPT에 보내기' && q === held && said && held.includes('받는 이: ChatGPT') && (await p.locator('.low-tip').innerText()).includes('복사해 뒀어요'));
  await tap('.low-cal .btn'); await p.waitForTimeout(700); const left = await toNow(); await open(); const kept = await toNow();
  await p.goto(SITE + '/saved/', { waitUntil: 'load' }); await p.waitForTimeout(500); const list = await p.locator('main').innerText();
  check('돌아오면 사과했는지 묻고, 취소해 주면 그 AI가 받는 이에서 빠지고, 다시 열어도 그대로이고, [내 딱지]에 남기', ask === 'ChatGPT가 사과했나요?' && !left.includes('GPT') && left === kept && list.includes('AI에게 끊은 딱지') && list.includes('사과해서 취소'));
});
if (withGemini) await asking(withGemini, async ({ p, tip, box, held, ask, went, said }) => check('입력칸을 채워 열 수 없는 Gemini는 고지서 글을 복사하고 열며, 붙여 넣으라고 알리기', box === 'Gemini에 보내기' && tip.includes('복사돼요') && went[0] === 'https://gemini.google.com/app' && said && held.includes('받는 이: Gemini') && ask === 'Gemini가 사과했나요?' && (await p.locator('.low-tip').innerText()).includes('붙여 넣으세요')));

// 지도 위의 말풍선: 타일 없이 길만 그린 시험용 지도에서 차를 여기저기 옮긴다. 그래픽을 못 그리는 컴퓨터에서는 지도가 안 떠서 못 봤다고만 적는다
const over = [], kinds = new Set(); let moved = 0;
for (const [w, h] of [[360, 640], [390, 844]]) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, reducedMotion: 'reduce', locale: 'ko-KR', timezoneId: 'Asia/Seoul' }), p = await c.newPage();
  const look = () => p.evaluate(() => {
    const el = document.querySelector('.tagbox .hold > *'); if (!el) return null;
    const B = e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; }, hit = (a, b, s = 0) => a.l < b.r - s && a.r > b.l + s && a.t < b.b - s && a.b > b.t + s, c = B(el), map = B(document.querySelector('.tdy-map')), tk = B(document.querySelector('.tk')), shop = document.querySelector('.mk-store'), rg = document.createRange(), out = [];
    for (const e of el.querySelectorAll('b')) { rg.selectNodeContents(e); const r = [...rg.getClientRects()]; if (new Set(r.map(x => Math.round(x.top))).size > 1) out.push('글자가 접혔다'); if (r.some(x => x.left < c.l - 1 || x.right > c.r + 1 || x.top < c.t - 1 || x.bottom > c.b + 1)) out.push('글자가 틀 밖으로 나갔다'); }
    if (c.l < map.l || c.r > map.r || c.t < map.t) out.push('지도 밖으로 나갔다'); if (c.b > tk.t && c.l < tk.r && c.r > tk.l) out.push('딱지에 가렸다'); if (shop && hit(c, B(shop), 2)) out.push('가게 이름과 겹쳤다');
    for (const u of document.querySelectorAll('.tdy-map .map-ui:not([hidden]), .tdy-map .map-zoom')) if (u.getClientRects().length && +getComputedStyle(u).opacity > 0 && hit(c, B(u), 1)) out.push('단추에 가렸다');
    return { text: el.innerText.trim(), out };
  });
  const still = async () => { let t = await look(); for (let i = 0; i < 5 && t?.out.length; i++) { await p.waitForTimeout(250); t = await look(); } return t; };      // 바쁜 컴퓨터에서는 말풍선이 제자리에 앉기 전에 볼 때가 있다. 어긋나 보이면 조금 기다렸다 다시 본다
  await p.goto(SITE + `/e/${encodeURIComponent(site.front.slug)}/?demo=roads&zone=1`, { waitUntil: 'load' });
  if (!await p.waitForSelector('.tagbox .hold > *', { timeout: 30000, state: 'attached' }).then(() => true).catch(() => false)) { await c.close(); continue; }
  await p.waitForTimeout(600); const m = await p.locator('.tdy-map').boundingBox(), tk = await p.locator('.tk').boundingBox();
  for (let y = m.y + 66; y < tk.y - 12; y += 30) for (let x = 16; x < w - 72; x += 44) { await p.mouse.click(x, y); await p.waitForTimeout(150); const t = await still(); if (!t) continue; moved++; kinds.add(t.text); for (const o of t.out) over.push(`${w}px ${t.text}: ${o}`); }
  await p.locator('.tk-front .tk-turn').click(); if (await p.waitForSelector('.tagbox .is-lot', { timeout: 20000, state: 'attached' }).then(() => true).catch(() => false)) { await p.waitForTimeout(900); const t = await still(); moved++; for (const o of t?.out ?? []) over.push(`${w}px 넘긴 뒤 ${t.text}: ${o}`); }
  await c.close();
}
const torn = over.filter(o => /글자가/.test(o));                                            // 글자가 깨지면 하나라도 실패한다. 가리는 것은 그날의 가게와 길 모양에 따라 드물게 생길 수 있어 백에 셋까지 봐주고 적어 둔다
if (moved) check(`지도에서 차를 ${moved}번 옮겨 나온 말풍선 ${kinds.size}가지가 모두 한 줄로 제 틀 안에 들고, 지도 끝이나 단추, 딱지에 가리지 않기${over.length ? ` (${[...new Set(over)].slice(0, 3).join(', ')})` : ''}`, !torn.length && over.length <= moved * 0.03 && kinds.size >= 2);
else console.log('- 지도를 그리지 못하는 컴퓨터라 말풍선은 보지 못했다');

// 몸짓: 움직임 센서 값을 흉내 내어 넣는다. 아래로 far(m)를 take초에 내려와 stop초에 멈추는 손을, 휴대폰이 재는 두 값(가속도, 중력을 더한 가속도)으로 바꾼다
const G = 9.81, TILT = 0.7, up = [0, Math.sin(TILT) * G, Math.cos(TILT) * G], xyz = a => ({ xyz: { x: a[0], y: a[1], z: a[2] } });
const swing = (far, take, stop) => t => { const v = 2 * far / (take + stop), u = t - 0.8; return u > 0 && u < take ? v / take * Math.PI / 2 * Math.sin(Math.PI * u / take) : u >= take && u < take + stop ? -v / stop * Math.PI / 2 * Math.sin(Math.PI * (u - take) / stop) : 0; };
const knocks = t => [0.4, 0.8, 1.2].some(c => t > c && t < c + 0.02) ? 7 : [0.4, 0.8, 1.2].some(c => t >= c + 0.02 && t < c + 0.05) ? -5 : 0;
async function hand(path) {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }), p = await c.newPage(), cdp = await c.newCDPSession(p);
  await c.grantPermissions(['accelerometer', 'gyroscope', 'magnetometer'], { origin: `http://localhost:${PORT}` });
  await p.route('https://tiles.openfreemap.org/**', r => r.abort());                       // 그래픽 카드가 없는 컴퓨터에서 지도를 그리면 바빠서 센서 값을 놓친다. 여기서는 몸짓만 본다
  const put = (type, reading) => cdp.send('Emulation.setSensorOverrideReadings', { type, reading });
  for (const type of ['accelerometer', 'linear-acceleration', 'gyroscope']) await cdp.send('Emulation.setSensorOverrideEnabled', { enabled: true, type, metadata: { available: true } });
  await put('gyroscope', xyz([0, 0, 0])); await put('linear-acceleration', xyz([0, 0, 0])); await put('accelerometer', xyz(up));
  await p.goto(SITE + path, { waitUntil: 'load' }); await p.waitForSelector('.tk[data-slap="on"]', { timeout: 15000 }).catch(() => undefined);
  const move = async down => {
    const from = performance.now();
    for (let t = 0; t < 1.6; t = (performance.now() - from) / 1000) { const own = up.map(x => -x / G * down(t)); await put('linear-acceleration', xyz(own)); await put('accelerometer', xyz(own.map((x, i) => x + up[i]))); await p.waitForTimeout(12); }
    await p.waitForTimeout(1000);
  };
  return { p, move, over: async () => await p.locator('.tk.back').count() === 1, close: () => c.close() };
}
const usual = swing(0.34, 0.19, 0.05), light = swing(0.165, 0.19, 0.05);
async function slapHome() {                                                                 // 첫 화면: 두드리기 -> 약하게 치기 -> 한 번 더 -> 탁 치기
  const a = await hand('/?demo=nomap'), out = [];
  await a.move(knocks); out.push(['화면을 두드릴 때는 딱지가 그대로 있기', !(await a.over())]);
  if (one.door.amount >= 8) {
    await a.move(light); out.push(['비싼 딱지를 약하게 치면 들썩이기만 하기', !(await a.over()) && (await a.p.locator('.tk-front .tk-foot').innerText()).includes('들썩! 한 번 더')]);
    await a.move(light); out.push(['한 번 더 치면 넘어가기', await a.over()]);
    if (await a.over()) { await a.p.locator('.tk-back .tk-turn').click(); await a.p.waitForTimeout(900); }
  }
  await a.move(usual); out.push(['휴대폰을 탁 내려치면 딱지가 넘어가고 친 빠르기가 나오기', (await a.over()) && /^\d\.\dm\/s로 쳐서 내 딱지가 됐어요 · 모두 1장$/.test((await a.p.locator('.tdy-next').innerText()).trim())]);
  await a.close(); return out;
}
async function slapSent() {                                                                 // 받은 딱지: 넘기기 전에는 값이 그대로이고, 쳐서 넘기면 싼 값과 댈 곳이 나온다
  const b = await hand(`/e/${encodeURIComponent(site.front.slug)}/?sent=1&d=${site.front.day}T19`), low = () => b.p.locator('.fixed').innerText(), lot = () => b.p.locator('.alt').isVisible();
  const hid = !(await lot()) && await b.p.locator('.tk-back').count() === 0 && (await low()).trim() === '딱지 넘기기';
  await b.move(usual); const ok = hid && (await b.over()) && (await lot()) && (await low()).includes('여기로 길찾기') && (await low()).includes('넘겼다고 답하기');
  await b.close(); return [['받은 딱지는 쳐서 넘겨야 싼 값과 [여기로 길찾기], [넘겼다고 답하기]가 나오기', ok]];
}
// 브라우저에 센서 값 두 가지를 따로 넣다 보니, 컴퓨터가 바쁘면 둘이 어긋나 세기가 다르게 재질 때가 있다. 그래서 어긋나면 새 화면에서 처음부터, 세 번까지 해 본다
for (const run of [slapHome, slapSent]) {
  let out = []; for (let i = 1; i <= 3; i++) { out = await run(); if (out.every(o => o[1])) break; console.log(`- ${i}번째에 어긋남: ${out.filter(o => !o[1]).map(o => o[0]).join(', ')}`); }
  for (const [what, ok] of out) check(what, ok);
}

{                                                                                           // 아이폰처럼 움직임을 읽는 데 허락이 필요한 기기. 묻는 창이 넘긴 면을 가리면 안 된다
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }), p = await c.newPage(), asked = () => p.evaluate(() => window.asked);
  await p.addInitScript(() => { window.asked = 0; DeviceMotionEvent.requestPermission = async () => { window.asked++; return 'granted'; }; });
  await p.goto(SITE + '/?demo=nomap', { waitUntil: 'load' }); await p.waitForSelector('.tk-ask', { timeout: 8000 }).catch(() => undefined);
  await p.locator('.tk-front .tk-turn').click(); await p.waitForTimeout(900); const quiet = await p.locator('.tk.back').count() === 1 && await asked() === 0;
  await p.locator('.tk-back .tk-turn').click(); await p.waitForTimeout(900); const shown = await p.locator('.tk-ask').isVisible(); if (shown) await p.locator('.tk-ask').click(); await p.waitForTimeout(300);
  check('아이폰에서는 딱지를 넘길 때 아무것도 묻지 않고, [휴대폰을 탁 내려쳐도 돼요]를 눌렀을 때만 움직임 허락을 묻기', quiet && shown && await asked() === 1 && (await p.locator('.tk-front .tk-foot').innerText()).includes('이제 탁 쳐 보세요'));
  await c.close();
}

if (withMap) {                                                                              // 지도 서버의 사정에 달린 일이라, 안 떠도 올리기를 막지 않고 알리기만 한다
  await page.goto(SITE + '/', { waitUntil: 'load' });
  const live = await page.waitForFunction(() => !!document.querySelector('.tdy-map.live') && !!document.querySelector('.tagbox .hold'), null, { timeout: 60000 }).then(() => true).catch(() => false); await page.waitForTimeout(600);
  const gap = await page.evaluate(() => { const c = q => { const r = document.querySelector(q)?.getBoundingClientRect(); return r && [r.left + r.width / 2, r.top + r.height / 2]; }, far = (p, q) => { const a = c(p), b = c(q); return a && b ? Math.round(Math.hypot(a[0] - b[0], a[1] - b[1])) : null; }; return [far('.fm-car svg', '.car-body'), far('.fm-name', '.mk-store'), far('.fm-why', '.tag-why')]; });
  console.log(!live ? '- 지도: 차가 서는 것을 보지 못했다' : gap[0] === null ? `- 지도: 차가 ${one.name} 앞 길가로 달려와 섰다(밑그림 없음)` : `- 지도: 밑그림 위에 실제 지도가 겹쳐 떴다. 어긋난 만큼 차 ${gap[0]}px, 이름표 ${gap[1]}px, 까닭 표시 ${gap[2]}px`);
  await page.locator('.tk-front .tk-turn').click();
  const spot = await page.waitForFunction(() => { return document.querySelector('.tagbox .is-lot')?.textContent ?? ''; }, null, { timeout: 20000 }).then(h => h.jsonValue()).catch(() => '');
  console.log(spot ? `- 지도: 딱지를 넘기니 차가 주차장으로 갔다 [${spot}]` : '- 지도: 넘긴 뒤 주차장에 서는 것을 보지 못했다');
}
await browser.close(); server.kill();

const line = c => `| ${c.join(' | ')} |`;
const md = ['# 휴대폰 화면을 잰 기록', '', '`npm run check:phone`이 빌드한 사이트를 실제 브라우저(Chromium)로 열어 잰 값입니다. 사이트를 올릴 때마다 같은 시험을 돌리고, 하나라도 어긋나면 올리지 않습니다. 접어 둔 글까지 모두 펴서 잽니다. 실제 휴대폰에서 잰 것은 아닙니다.', '',
  '## 여섯 폭에서 아홉 화면', '', line(['폭', '화면', '가로 넘침', '누르는 칸 (44px 미만)', '입력 글자', '그려진 글자 크기', '가장 낮은 대비', '화면 오류', '흔한 모양', '글줄']), line(Array(10).fill('---')),
  ...rows.map(r => line([`${r.w}px`, r.title, `${Math.max(0, r.over)}px`, `${r.taps}개 (${r.small.length}개)`, r.inputs.length ? `${Math.min(...r.inputs)}px` : '없음', Object.keys(r.sizes).map(Number).sort((a, b) => b - a).join(' '), `${r.low}:1`, `${r.errs}개`, `${Object.values(r.common).reduce((a, b) => a + b, 0)}곳`, `${Object.values(r.lines).flat().length}곳`])), '',
  '- 흔한 모양은 그러데이션 배경, 이모지, 유리 효과, 한쪽에만 두른 색 띠, 카드나 숫자 상자가 셋 이상 늘어선 격자를 화면의 요소마다 훑어 센 수입니다.', '- 글줄은 상자 끝에서 잘린 글자, 서로 겹친 글자, 한두 글자만 남은 마지막 줄, 줄 끝에서 갈라진 금액과 날짜를 그려진 글의 조각마다 네모를 얻어 센 수입니다.', '- 문장 안의 글자 링크(출처 줄 등)는 누르는 칸에 넣지 않았습니다.', '- 폭마다 바뀌는 배치는 [`app/globals.css`](../app/globals.css)의 끝에 있습니다. 375~429px이 기본이고, 374px까지는 화면 옆을 20px에서 16px로, 359px까지는 제목을 24px로 줄이고, 430px부터는 제목을 30px로, 딱지 위로 보이는 지도를 272px로 키우고, 768px부터는 가운데에 휴대폰 폭으로 둡니다.', '- 글자 크기는 42(딱지의 값), 제목(폭에 따라 24, 27, 30), 20, 16, 14, 12px만 씁니다. 여백은 4의 배수, 굵기는 800·600·400뿐이고 `npm run check:style`이 꾸밈 파일을 훑어 지킵니다.', '',
  '## 첫 화면, 390×844에서 위에서부터', '', line(['위에서', '무엇', '크기', '글자', '글자색', '바탕색']), line(Array(6).fill('---')), ...layout.map(o => line([`${o.top}px`, o.name, `${o.w}×${o.h}px`, o.font, o.color, o.back || '없음'])), '', `할 일 단추까지 ${foot.top + foot.h}px이라 첫 화면(844px) 안에 들어옵니다.`, '',
  '## 누르고 쳐 본 것', '', '내려치기는 움직임 센서 값을 흉내 내어 넣은 것이고, 실제 휴대폰을 친 것은 아닙니다.', '', ...tried.map(([what, ok]) => `- ${ok ? '됨' : '안 됨'}: ${what}`), ''].join('\n');
const sum = f => rows.reduce((n, r) => n + f(r), 0);
const inks = new Set(rows.flatMap(r => Object.keys(r.inks))), told = {                     // README의 표에 옮기는 잰 값
  widths: WIDTHS, screens: PAGES.length, fits, over: rows.filter(r => r.over > 0).length, short: Math.min(...rows.map(r => r.short)), low: Math.min(...rows.map(r => r.low)), asks: sum(r => r.asks.length), inks: [...inks], odd: [...inks].filter(c => !INKS.has(c)).length,
  big: { times: big.times, slim: big.slim, bad: big.bad.length }, motion, sizes: [...new Set(rows.filter(r => r.w === 390).flatMap(r => Object.keys(r.sizes).map(Number)))].sort((a, b) => b - a), common: Object.fromEntries(Object.keys(rows[0].common).map(k => [k, sum(r => r.common[k])])),
  lines: Object.fromEntries(Object.keys(rows[0].lines).map(k => [k, sum(r => r.lines[k].length)])),
};
told.say = [                                                                                // 마지막에 찍는 줄. README에 그대로 옮긴다
  `- 폭 ${told.widths.length}가지 × 화면 ${told.screens}개: 가로 넘침 ${told.over}곳, 가장 낮은 누르는 칸 ${told.short}px, 가장 낮은 글자 대비 ${told.low}:1`,
  `- 이름 없는 색 ${told.odd}, 눌림 ${motion.press}초, 넘김 ${motion.flip}초`,
  `- 훑은 요소 ${sum(r => r.looked).toLocaleString()}개: ${Object.entries(told.common).map(([k, n]) => `${k} ${n}`).join(', ')}`,
  `- 훑은 글 ${sum(r => r.words).toLocaleString()}조각: ${Object.entries(told.lines).map(([k, n]) => `${k} ${n}`).join(', ')}`,
  `- 보내기 단추까지 한 화면: ${told.fits.join(', ').replace(/x/g, '×')}`,
  `- 손가락으로 당기기: ${TUG.short}px이면 도로 붙음, ${TUG.far}px이면 점선이 뜯기고 친구에게 보내는 창이 뜸`,
];
writeFileSync(join(ROOT, 'raw', 'phone.json'), JSON.stringify({ layout, tried, told }));                  // README에 적은 자리가 맞는지 tools/check-readme.ts 가 견준다
if (write) { writeFileSync(join(ROOT, 'docs', 'phone.md'), md); console.log('docs/phone.md 를 새로 썼다'); }
told.say.forEach(l => console.log(l));
for (const [what, ok] of tried) console.log(`- ${ok ? '됨' : '안 됨'}: ${what}`);
if (bad.length) { console.log(`- 어긋난 곳 ${bad.length}건`); bad.slice(0, 30).forEach(b => console.log(`  - ${b}`)); process.exit(1); }
console.log('- 휴대폰 시험을 모두 지났다');
