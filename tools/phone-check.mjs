// 여섯 폭(320, 360, 390, 430, 768, 1280px)에서 아홉 화면을 실제로 열어 재고, 하나라도 어긋나면 실패한다.
//   가로 넘침 0px · 단추와 누르는 줄 44px 이상 · 입력 글자 16px 이상 · 그려진 글자가 정해 둔 여섯 크기뿐 · 글자와 바탕의 대비 4.5:1 이상 · 화면 오류 0개
//   그려진 색이 app/globals.css 맨 위에 이름 붙인 색뿐인지, 흔한 모양(그러데이션, 이모지, 유리 효과, 한쪽 색 띠, 카드 격자)이 하나도 없는지도 화면의 요소를 모두 훑어 센다.
//   글줄도 본다: 상자 끝에서 잘린 글자, 서로 겹친 글자, 한두 글자만 남은 마지막 줄, 줄 끝에서 갈라진 금액과 날짜가 하나라도 있으면 실패한다.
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

const ROOT = join(import.meta.dirname, '..'), BASE = process.env.BASE_PATH || '', PORT = 4177, SITE = `http://localhost:${PORT}${BASE}`;
const site = JSON.parse(readFileSync(join(ROOT, 'raw', 'site', 'pages.json'), 'utf8')), one = site.stores[site.front.slug];
const WIDTHS = [320, 360, 390, 430, 768, 1280], write = process.argv.includes('--write'), withMap = process.argv.includes('--map');
const PAGES = [['첫 화면', '/'], ['가게', `/e/${encodeURIComponent(site.front.slug)}/`], ['받은 딱지', `/e/${encodeURIComponent(site.front.slug)}/?sent=1`], ['동네 목록', '/r/seoul-jung/'], ['찾기', '/search/?q=' + encodeURIComponent('을지로')], ['내 딱지', '/saved/'], ['이번 주', `/w/${site.week}/`], ['질문', '/q/places-dining--seoul-seocho/'], ['안내', '/method/']];
const bad = [], rows = [], css = readFileSync(join(ROOT, 'app', 'globals.css'), 'utf8'), INKS = new Set(['#ffffff', ...[...css.matchAll(/--[\w-]+: (#[0-9a-f]{6})\b/gi)].map(m => m[1].toLowerCase())]);      // 이름 붙인 색과 흰 바탕

const server = spawn(process.execPath, [join(ROOT, 'tools', 'serve-out.mjs'), String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] });
process.on('exit', () => server.kill());
await new Promise(ok => server.stdout.once('data', ok));
const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--font-render-hinting=none'] });

// 화면 안에서 도는 자: 넘침, 누르는 칸, 글자 크기, 대비
const measure = () => {
  for (const a of document.getAnimations()) try { a.finish(); } catch { /* 끝이 없는 움직임은 그대로 둔다 */ }      // 딱지가 붙는 중에 재면 기운 글줄끼리 겹쳐 보인다. 움직임을 끝까지 보내고 잰다
  const seen = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0 && !el.closest('[hidden],[aria-hidden="true"],.maplibregl-ctrl,.maplibregl-canvas-container,.sr'); };
  const name = el => (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 24);
  const taps = [...document.querySelectorAll('a[href],button,summary,input,[role="button"]')].filter(el => seen(el) && !(el.matches('a') && el.closest('p,small')) && !el.closest('.tdy-sub'));
  const area = el => (el.matches('.row-go') ? el.closest('.row,.won') : el).getBoundingClientRect();          // 목록의 가게 이름은 줄 전체가 누르는 칸이다
  const small = taps.map(el => ({ el, r: area(el) })).filter(o => o.r.height < 43.5 || o.r.width < 43.5).map(o => `${name(o.el)} ${Math.round(o.r.width)}x${Math.round(o.r.height)}`);
  const inputs = [...document.querySelectorAll('input')].filter(seen).map(el => parseFloat(getComputedStyle(el).fontSize));
  const rgb = c => { const m = c.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0]; return { r: m[0], g: m[1], b: m[2], a: m[3] ?? 1 }; };
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  let low = 99, lowAt = ''; const sizes = {}, inks = {};
  const hex = c => '#' + [c.r, c.g, c.b].map(x => Math.round(x).toString(16).padStart(2, '0')).join('');
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let t = walk.nextNode(); t; t = walk.nextNode()) {
    const el = t.parentElement; if (!t.textContent.trim() || !el || el.closest('script,style,svg') || !seen(el)) continue;
    const s = getComputedStyle(el), size = parseFloat(s.fontSize);
    sizes[size] ??= t.textContent.trim().slice(0, 20);
    let box = el, bg = null; while (box && !bg) { const c = rgb(getComputedStyle(box).backgroundColor); if (c.a > 0.75) bg = c; box = box.parentElement; }
    const a = lum(rgb(s.color)), b = lum(bg ?? { r: 255, g: 255, b: 255 }), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (ratio < low) { low = ratio; lowAt = t.textContent.trim().slice(0, 20); }
  }
  // 흔한 모양 세기: 그러데이션 배경, 그림 글자(이모지), 유리 효과, 한쪽에만 두른 색 띠, 카드나 숫자 상자가 셋 이상 늘어선 격자. 요소마다 그 자신과 ::before, ::after의 꾸밈을 본다
  const gray = c => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) < 24;
  // 한쪽에만 두른 3px 이상의 색
  const strip = s => { const side = ['Left', 'Right', 'Top', 'Bottom'].map(k => [parseFloat(s[`border${k}Width`]) || 0, rgb(s[`border${k}Color`])]); return side.some(([w, c], i) => w >= 3 && !gray(c) && side.every(([o], j) => i === j || o === 0)); };
  const emoji = el => [...el.childNodes].some(t => t.nodeType === 3 && /\p{Extended_Pictographic}/u.test(t.textContent.replace(/[©®™]/g, '')));
  const boxes = el => [...el.children].filter(c => { const r = c.getBoundingClientRect(), s = getComputedStyle(c), edge = parseFloat(s.borderTopWidth) > 0 && parseFloat(s.borderLeftWidth) > 0; return r.width >= 100 && r.height >= 60 && parseFloat(s.borderTopLeftRadius) >= 6 && (rgb(s.backgroundColor).a > 0.1 || edge || s.boxShadow !== 'none'); }).length;
  const COMMON = {
    '그러데이션': s => /gradient/.test(s.backgroundImage),
    '유리 효과': s => s.backdropFilter !== 'none',
    '한쪽 색 띠': s => strip(s),
    '이모지': (s, el) => emoji(el),
    '카드 격자': (s, el) => boxes(el) >= 3,
  };
  const common = Object.fromEntries(Object.keys(COMMON).map(k => [k, 0])); let looked = 0;
  for (const el of document.body.querySelectorAll('*')) {
    if (el.closest('script,style,.maplibregl-map')) continue;
    looked++;
    const styles = [getComputedStyle(el), getComputedStyle(el, '::before'), getComputedStyle(el, '::after')];
    for (const [k, has] of Object.entries(COMMON)) if (styles.some(s => has(s, el))) common[k]++;
    if (!el.closest('svg,[hidden]') && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden') {                                                                      // 그려진 색: 글자, 바탕, 테두리
      const s = getComputedStyle(el), put = c => { if (c.a > 0) inks[hex(c)] ??= name(el); }; put(rgb(s.backgroundColor));
      for (const k of ['::before', '::after']) { const q = getComputedStyle(el, k); if (q.content !== 'none' && q.content !== 'normal') put(rgb(q.backgroundColor)); }      // 딱지의 종이는 ::before 에 그린다
      if ([...el.childNodes].some(t => t.nodeType === 3 && t.textContent.trim())) put(rgb(s.color));
      for (const k of ['Left', 'Right', 'Top', 'Bottom']) if (parseFloat(s[`border${k}Width`]) > 0 && s[`border${k}Style`] !== 'none') put(rgb(s[`border${k}Color`]));
    }
  }
  // 글줄 세기: 화면에 그려진 글의 조각마다 네모를 얻어 잘림, 겹침, 마지막 줄, 갈라짐을 본다. 화면에 붙어 다니는 단추 뒤로 지나가는 글은 겹친 것으로 치지 않는다
  const range = document.createRange(), lines = { '잘린 글자': [], '겹친 글자': [], '한두 글자만 남은 줄': [], '갈라진 금액과 날짜': [] }, drawn = [], say = s => s.trim().replace(/\s+/g, ' ').slice(0, 24);
  const rowsOf = rects => { const out = []; for (const r of [...rects].filter(r => r.width >= 1 && r.height >= 1).sort((a, b) => b.height - a.height)) { const l = out.find(o => Math.min(o.b, r.bottom) - Math.max(o.t, r.top) > r.height / 2); if (l) { l.l = Math.min(l.l, r.left); l.r = Math.max(l.r, r.right); } else out.push({ t: r.top, b: r.bottom, l: r.left, r: r.right }); } return out.sort((a, b) => a.t - b.t); };
  const stuck = el => { for (let e = el; e; e = e.parentElement) if (/fixed|sticky/.test(getComputedStyle(e).position)) return true; return false; };
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let t = texts.nextNode(); t; t = texts.nextNode()) {
    const el = t.parentElement, s = t.textContent; if (!s.trim() || !el || el.closest('script,style,svg') || !seen(el)) continue;
    range.selectNodeContents(t); const rects = [...range.getClientRects()].filter(r => r.width > 2), held = stuck(el);
    for (const r of rects) drawn.push({ t0: t, held, s, l: r.left, r: r.right, t: r.top, b: r.bottom });
    for (let e = el, n = 0; e && n < 4; e = e.parentElement, n++) { const edge = e.getBoundingClientRect(); if (/hidden|clip/.test(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 1 && rects.some(r => r.right > edge.right + 1 && r.left < edge.right)) { lines['잘린 글자'].push(say(s)); break; } }
    for (const m of s.matchAll(/\d[\d,.]*(?:만 [\d,]*원|만 원|원|분|m)|\d+월 \d+일|\d{4}-\d\d-\d\d/g)) { range.setStart(t, m.index); range.setEnd(t, m.index + m[0].length); if (rowsOf(range.getClientRects()).length > 1) lines['갈라진 금액과 날짜'].push(say(s.slice(Math.max(0, m.index - 8)))); }
  }
  for (const el of document.body.querySelectorAll('*')) {
    if (el.closest('script,style,svg') || getComputedStyle(el).display === 'inline' || ![...el.childNodes].some(t => t.nodeType === 3 && t.textContent.trim()) || !seen(el)) continue;
    range.selectNodeContents(el); const ls = rowsOf(range.getClientRects()), last = ls.at(-1); if (ls.length > 1 && last.r - last.l < parseFloat(getComputedStyle(el).fontSize) * 1.7) lines['한두 글자만 남은 줄'].push(say(el.textContent.slice(-24)));
  }
  drawn.forEach((a, i) => { for (let j = i + 1; j < drawn.length; j++) { const b = drawn[j]; if (a.held === b.held && Math.min(a.r, b.r) - Math.max(a.l, b.l) > 2 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 4 && a.t0 !== b.t0) lines['겹친 글자'].push(`${say(a.s)} × ${say(b.s)}`); } });
  return { lines, words: drawn.length, asks: [...(window.asked ?? []), ...[...document.querySelectorAll('dialog[open],[role="dialog"],[role="alertdialog"]')].map(name)], common, looked, over: document.documentElement.scrollWidth - innerWidth, tall: document.documentElement.scrollHeight, taps: taps.length, small, short: Math.round(Math.min(...taps.map(el => area(el).height))), inputs, sizes, inks, low: +low.toFixed(1), lowAt };
};

for (const w of WIDTHS) for (const [title, path] of PAGES) {
  const phone = w < 700, ctx = await browser.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: 2, isMobile: phone, hasTouch: phone, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }), page = await ctx.newPage(), errs = [];
  await page.addInitScript(() => {                                                          // 열자마자 묻는 일을 센다
    window.asked = []; for (const k of ['alert', 'confirm', 'prompt']) window[k] = () => { window.asked.push(k); return null; };
    for (const k of ['getCurrentPosition', 'watchPosition']) Geolocation.prototype[k] = () => { window.asked.push('위치'); return 0; };
    if (window.Notification) Notification.requestPermission = async () => { window.asked.push('알림'); return 'denied'; };
  });
  page.on('pageerror', e => errs.push(String(e).slice(0, 160)));
  await page.goto(SITE + path, { waitUntil: 'load' }); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));                // 접어 둔 글까지 펴서 잰다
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

const sight = await (async () => {                                                          // 자가 눈이 멀지 않았는지: 일부러 망친 쪽에서는 글줄의 네 가지를 모두 찾아내야 한다
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await p.setContent('<body style="font:16px/1.5 sans-serif"><p style="width:60px;overflow:hidden;white-space:nowrap">끝이 잘려 나간 긴 이름</p><p style="height:24px">밑에 깔린 글<span style="position:absolute;left:8px;top:58px">위에 얹힌 글</span></p><p>앞줄<br>끝</p><p style="width:44px">딱지 4만 원</p>');
  const m = await p.evaluate(measure); await p.close(); return Object.values(m.lines).every(v => v.length > 0);
})();

// 첫 화면 390x844: 위에서부터 무엇이 몇 px에 오는가
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }), page = await ctx.newPage();
await page.goto(SITE + '/', { waitUntil: 'load' }); await page.addStyleTag({ content: '.net-fail { display: none !important; }' }); await page.waitForTimeout(1200);      // 지도를 못 받는 컴퓨터에서 재도 그 알림에 자리가 밀리지 않게 한다
const layout = await page.evaluate(() => { const hex = c => { const m = c.match(/[\d.]+/g)?.map(Number) ?? []; return m[3] === 0 ? '' : '#' + m.slice(0, 3).map(x => Math.round(x).toString(16).padStart(2, '0')).join(''); }, face = el => el.querySelector('.tk-front') ?? (el.matches('.tk-turn') ? el.firstElementChild : el); return [['제목 두 줄', '.tdy-h'], ['설명 한 줄', '.tdy-sub'], ['GenRank.com 원본 링크', '.tdy-sub + .tdy-src a'], ['지도', '.tdy-map'], ['가는 때 단추', '.tdy-map .chip'], ['딱지 한 장', '.tdy .tk'], ['딱지에 적힌 값', '.tk-front .tk-stub b'], ['[딱지 넘기기]', '.tk-front .tk-turn'], ['지도의 색 풀이', '.tdy .legend'], ['뜯으면, 넘기면 어떻게 되는지', '.tdy-next'], ['[딱지 보내기]', '.tdy-do .btn'], ['[약속에 담기]', '.tdy-do .act'], ['다시 여는 까닭', '.tdy-again'], ['가게를 넣는 칸', '.ask .search'], ['이번 주 딱지 값', '.wk'], ['AI가 말하지 않은 것', '.find'], ['다시 열 때', '.again']]
  .map(([name, q]) => { const el = document.querySelector(q), r = el.getBoundingClientRect(), s = getComputedStyle(face(el)); return { name, top: Math.round(r.top + scrollY), left: Math.round(r.left), h: Math.round(r.height), w: Math.round(r.width), font: `${parseFloat(s.fontSize)}px ${s.fontWeight}`, color: hex(s.color), back: hex(s.backgroundColor) || (name === '딱지 한 장' ? s.getPropertyValue('--paper').trim() : '') }; }); });
const foot = layout.find(o => o.name === '[딱지 보내기]');
if (foot.top + foot.h > 844) bad.push(`첫 화면 390px: 할 일 단추가 첫 화면 밖에 있다 (${foot.top + foot.h}px)`);

// 움직임의 빠르기: 검은 단추를 누른 채 잰 눌리는 시간과, 딱지가 넘어가는 시간. 누른 손가락은 단추 밖에서 떼어 화면이 넘어가지 않게 한다
const pace = q => page.evaluate(s => parseFloat(getComputedStyle(document.querySelector(s)).transitionDuration), q), motion = { flip: await pace('.tdy .tk-in') };
await page.mouse.move(foot.left + foot.w / 2, foot.top + foot.h / 2); await page.mouse.down(); motion.press = await pace('.tdy-do .btn'); await page.mouse.move(4, 4); await page.mouse.up();
if (!(motion.press <= 0.1 && motion.flip > 0.2 && motion.flip < 0.8)) bad.push(`움직임의 빠르기가 다르다: 눌림 ${motion.press}초, 넘김 ${motion.flip}초`);

// 눌러 보기
const tried = [], fits = [], check = (what, ok) => { tried.push([what, ok]); if (!ok) bad.push(`안 된다: ${what}`); };
check('일부러 망친 쪽에서 잘린 글자, 겹친 글자, 한두 글자만 남은 줄, 갈라진 금액을 모두 찾아내기', sight);
const text = q => page.locator(q).first().innerText();
const go = () => page.locator('.tdy-do').innerText(), hides = await page.locator('.tk-back').count() === 0 && !/길찾기/.test(await go());
await page.locator('.tk-front .tk-turn').click(); await page.waitForTimeout(900);
check('[딱지 넘기기]를 눌러 넘기기', await page.locator('.tk.back').count() === 1 && await page.locator('.tk-back[aria-hidden="false"]').count() === 1);
const turned = await text('.tk-back'), fee = one.lots.map(l => l.fee).filter(f => f !== null && turned.includes(`${f.toLocaleString()}원`));
check('넘기기 전에는 얼마로 바뀌는지 안 보이고, 넘기면 2시간 요금과 걷는 시간, [여기로 길찾기]가 나오기', hides && fee.length > 0 && /걸어서 \d+분/.test(turned) && /딱지 보내기[\s\S]*여기로 길찾기/.test(await go()));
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
// 주소창 때문에 화면이 낮은 휴대폰: 첫 화면은 [친구에게 딱지 보내기]까지(700px가 넘으면 그 아래 다시 여는 까닭 한 줄까지), 가게 화면은 딱지까지 아래의 단추 줄에 가리지 않고 한 화면에 들어온다
for (const [w, h] of [[360, 640], [375, 667], [390, 664], [402, 714], [412, 783], [390, 844]]) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }), p = await c.newPage(), edge = q => p.evaluate(q => document.querySelector(q)?.getBoundingClientRect().bottom ?? 1e4, q);
  await p.goto(SITE + '/', { waitUntil: 'load' }); await p.addStyleTag({ content: '.net-fail { display: none !important; }' }); await p.waitForTimeout(500); const send = await edge('.tdy-do .btn'), again = await edge('.tdy-again');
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
  await p.locator('.tdy-do .btn').click(); await p.waitForTimeout(1700); check('[친구에게 딱지 보내기]를 눌러도 똑같이 뜯겨 보내지기', (await sent()).length === 2 && (await sent())[1].url === one1.url);
  await p.locator('.tk-front .tk-pull').tap(); await p.waitForTimeout(1700); check('딱지 위의 작은 [당겨서 뜯기]를 눌러도 넘어가지 않고 뜯겨 보내지기', (await sent()).length === 3 && (await sent())[2].url === one1.url && await still());
  await p.evaluate(() => { window.refuse = true; }); await drag(TUG.far, 4); const piece = p.locator('.low'), asks = await piece.count() === 1 && (await piece.innerText()).includes('누구에게 보낼까요?') && (await piece.locator('.low-torn').innerText()).includes('딱지');     // 아이폰 사파리는 당긴 손짓만으로는 보내기 창을 띄워 주지 않는다
  if (asks) await piece.locator('.btn').click(); await p.waitForTimeout(600); check('당긴 손짓으로는 보내기 창을 못 띄우는 브라우저에서는 뜯은 조각을 든 창이 올라오고, 한 번 누르면 보내지기', asks && await piece.count() === 0 && (await sent()).length === 4 && (await sent())[3].url === one1.url);
  const top = await p.evaluate(() => scrollY); await drag(3, -160); check('딱지에 손을 대고 위로 밀면 뜯기지 않고 화면이 넘어가기', await p.evaluate(() => scrollY) > top + 40 && (await sent()).length === 4 && await still());
  await c.close();
}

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
  motion, sizes: [...new Set(rows.filter(r => r.w === 390).flatMap(r => Object.keys(r.sizes).map(Number)))].sort((a, b) => b - a), common: Object.fromEntries(Object.keys(rows[0].common).map(k => [k, sum(r => r.common[k])])),
  lines: Object.fromEntries(Object.keys(rows[0].lines).map(k => [k, sum(r => r.lines[k].length)])),
};
told.say = [                                                                                // 마지막에 찍는 줄. README에 그대로 옮긴다
  `- 폭 ${told.widths.length}가지 × 화면 ${told.screens}개: 가로 넘침 ${told.over}곳, 가장 낮은 누르는 칸 ${told.short}px, 가장 낮은 글자 대비 ${told.low}:1, 이름 없는 색 ${told.odd}, 눌림 ${motion.press}초, 넘김 ${motion.flip}초`,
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
