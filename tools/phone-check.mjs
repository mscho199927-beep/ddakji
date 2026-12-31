// 여섯 폭(320, 360, 390, 430, 768, 1280px)에서 네 화면을 실제로 열어 재고, 하나라도 어긋나면 실패한다.
//   가로 넘침 0px · 단추와 누르는 줄 44px 이상 · 입력 글자 16px 이상 · 가장 작은 글자 12px 이상 · 글자와 바탕의 대비 4.5:1 이상 · 화면 오류 0개
//   첫 화면에서는 위에서 몇 px에 무엇이 오는지도 재고, 딱지 뒤집기, 시간 바꾸기, 지도 실패 안내가 되는지 눌러 본다.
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
const PAGES = [['첫 화면', '/'], ['가게', `/e/${encodeURIComponent(site.front.slug)}/`], ['찾기', '/search/?q=' + encodeURIComponent('을지로')], ['이번 주', `/w/${site.week}/`]];
const bad = [], rows = [];

const server = spawn(process.execPath, [join(ROOT, 'tools', 'serve-out.mjs'), String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] });
process.on('exit', () => server.kill());
await new Promise(ok => server.stdout.once('data', ok));
const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

// 화면 안에서 도는 자: 넘침, 누르는 칸, 글자 크기, 대비
const measure = () => {
  const seen = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0 && !el.closest('[hidden],[aria-hidden="true"],.maplibregl-ctrl,.maplibregl-canvas-container,.sr'); };
  const name = el => (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 24);
  const taps = [...document.querySelectorAll('a[href],button,summary,input,[role="button"]')].filter(el => seen(el) && !(el.matches('a') && el.closest('p')) && !el.closest('.tdy-sub'));
  const small = taps.map(el => ({ el, r: el.getBoundingClientRect() })).filter(o => o.r.height < 43.5 || o.r.width < 43.5).map(o => `${name(o.el)} ${Math.round(o.r.width)}x${Math.round(o.r.height)}`);
  const inputs = [...document.querySelectorAll('input')].filter(seen).map(el => parseFloat(getComputedStyle(el).fontSize));
  const rgb = c => { const m = c.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0]; return { r: m[0], g: m[1], b: m[2], a: m[3] ?? 1 }; };
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  let tiny = 99, tinyAt = '', low = 99, lowAt = '';
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let t = walk.nextNode(); t; t = walk.nextNode()) {
    const el = t.parentElement; if (!t.textContent.trim() || !el || el.closest('script,style,svg') || !seen(el)) continue;
    const s = getComputedStyle(el), size = parseFloat(s.fontSize);
    if (size < tiny) { tiny = size; tinyAt = t.textContent.trim().slice(0, 20); }
    let box = el, bg = null; while (box && !bg) { const c = rgb(getComputedStyle(box).backgroundColor); if (c.a > 0.75) bg = c; box = box.parentElement; }
    const a = lum(rgb(s.color)), b = lum(bg ?? { r: 255, g: 255, b: 255 }), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (ratio < low) { low = ratio; lowAt = t.textContent.trim().slice(0, 20); }
  }
  return { over: document.documentElement.scrollWidth - innerWidth, tall: document.documentElement.scrollHeight, taps: taps.length, small, inputs, tiny, tinyAt, low: +low.toFixed(1), lowAt };
};

for (const w of WIDTHS) for (const [title, path] of PAGES) {
  const phone = w < 700, ctx = await browser.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: 2, isMobile: phone, hasTouch: phone, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }), page = await ctx.newPage(), errs = [];
  page.on('pageerror', e => errs.push(String(e).slice(0, 160)));
  await page.goto(SITE + path, { waitUntil: 'load' }); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));                // 접어 둔 글까지 펴서 잰다
  await page.waitForTimeout(150);
  const m = await page.evaluate(measure), at = `${title} ${w}px`;
  if (m.over > 0) bad.push(`${at}: 가로로 ${m.over}px 넘친다`);
  if (m.small.length) bad.push(`${at}: 44px보다 작은 누르는 칸 ${m.small.slice(0, 4).join(', ')}`);
  if (m.inputs.some(x => x < 16)) bad.push(`${at}: 입력 글자가 ${Math.min(...m.inputs)}px`);
  if (m.tiny < 12) bad.push(`${at}: 가장 작은 글자 ${m.tiny}px (${m.tinyAt})`);
  if (m.low < 4.5) bad.push(`${at}: 대비 ${m.low}:1 (${m.lowAt})`);
  if (errs.length) bad.push(`${at}: 화면 오류 ${errs[0]}`);
  rows.push({ w, title, ...m, errs: errs.length });
  await ctx.close();
}

// 첫 화면 390x844: 위에서부터 무엇이 몇 px에 오는가
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }), page = await ctx.newPage();
await page.goto(SITE + '/', { waitUntil: 'load' }); await page.waitForTimeout(1200);
const layout = await page.evaluate(() => [['제목 두 줄', '.tdy-h'], ['설명 한 줄', '.tdy-sub'], ['지도', '.tdy-map'], ['가는 때 단추', '.tdy-map .chip'], ['딱지 한 장', '.tdy .tk'], ['GenRank.com 원본 링크', '.tdy-src'], ['[주차장 길찾기]', '.tdy-do .btn'], ['[약속에 담기] [보내기]', '.tdy-do .act'], ['가게를 넣는 칸', '.ask .search'], ['이번 주 딱지', '.wk'], ['AI가 말하지 않은 것', '.find'], ['다시 열 때', '.again']]
  .map(([name, q]) => { const el = document.querySelector(q), r = el.getBoundingClientRect(), s = getComputedStyle(el); return { name, top: Math.round(r.top + scrollY), h: Math.round(r.height), w: Math.round(r.width), font: `${parseFloat(s.fontSize)}px ${s.fontWeight}` }; }));
const foot = layout.find(o => o.name === '[주차장 길찾기]');
if (foot.top + foot.h > 844) bad.push(`첫 화면 390px: 할 일 단추가 첫 화면 밖에 있다 (${foot.top + foot.h}px)`);

// 눌러 보기
const tried = [], check = (what, ok) => { tried.push([what, ok]); if (!ok) bad.push(`첫 화면: ${what}이 안 된다`); };
const text = q => page.locator(q).first().innerText();
await page.locator('.tk-front .tk-turn').click(); await page.waitForTimeout(700);
check('딱지를 눌러 뒤집기', await page.locator('.tk.back').count() === 1 && await page.locator('.tk-back[aria-hidden="false"]').count() === 1);
await page.locator('.tdy-map .chip').first().click(); await page.waitForTimeout(400);
await page.locator('.low-quick .pill').nth(2).click(); await page.waitForTimeout(300);
const chosen = await text('.low-sum b'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
check('시간을 바꾸면 딱지와 지도의 시간이 바뀌기', (await text('.tdy-map .chip')).trim() === chosen.trim());
await page.goto(SITE + '/?demo=nomap', { waitUntil: 'load' }); await page.waitForTimeout(900);
check('지도를 못 받았을 때 안내와 [다시 불러오기]', (await text('.net-fail')).includes('지도를 불러오지 못했어요') && await page.locator('.net-fail .pill').isVisible() && await page.locator('.tk-front').isVisible());
await page.goto(SITE + '/search/?q=' + encodeURIComponent('없는가게이름'), { waitUntil: 'load' });
await page.waitForFunction(() => /찾지 못했어요/.test(document.querySelector('.results')?.textContent ?? ''), null, { timeout: 20000 }).catch(() => undefined);
check('못 찾았을 때 안내', (await text('.results')).includes('찾지 못했어요'));
if (withMap) {                                                                              // 지도 서버의 사정에 달린 일이라, 안 떠도 올리기를 막지 않고 알리기만 한다
  await page.goto(SITE + '/', { waitUntil: 'load' });
  await page.waitForSelector('.tk-in[data-hit]', { timeout: 45000 }).catch(() => undefined); await page.waitForTimeout(600);
  const tag = (await page.locator('.tagbox .tag').first().innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
  console.log(tag.includes(`${one.door.amount}만 원`) ? `- 지도: 차가 ${one.name} 앞 길가로 달려와 서고 딱지가 붙었다 [${tag}]` : `- 지도: 딱지가 붙는 것을 보지 못했다 [${tag || '지도가 안 떴다'}]`);
  await page.locator('.tk-front .tk-turn').click();
  const lot = await page.waitForFunction(() => { const t = document.querySelector('.tagbox .tag')?.textContent ?? ''; return t.includes('주차장') ? t : ''; }, null, { timeout: 20000 }).then(h => h.jsonValue()).catch(() => '');
  console.log(lot ? `- 지도: 딱지를 뒤집으니 차가 주차장으로 갔다 [${lot}]` : '- 지도: 뒤집은 뒤 주차장에 서는 것을 보지 못했다');
}
await browser.close(); server.kill();

const line = c => `| ${c.join(' | ')} |`;
const md = ['# 휴대폰 화면을 잰 기록', '', '`npm run check:phone`이 빌드한 사이트를 실제 브라우저(Chromium)로 열어 잰 값입니다. 사이트를 올릴 때마다 같은 시험을 돌리고, 하나라도 어긋나면 올리지 않습니다. 접어 둔 글까지 모두 펴서 잽니다. 실제 휴대폰에서 잰 것은 아닙니다.', '',
  '## 여섯 폭에서 네 화면', '', line(['폭', '화면', '가로 넘침', '누르는 칸 (44px 미만)', '입력 글자', '가장 작은 글자', '가장 낮은 대비', '화면 오류']), line(Array(8).fill('---')),
  ...rows.map(r => line([`${r.w}px`, r.title, `${Math.max(0, r.over)}px`, `${r.taps}개 (${r.small.length}개)`, r.inputs.length ? `${Math.min(...r.inputs)}px` : '없음', `${r.tiny}px`, `${r.low}:1`, `${r.errs}개`])), '',
  '- 문장 안의 글자 링크(출처 줄 등)는 누르는 칸에 넣지 않았습니다.', '- 폭마다 바뀌는 배치는 [`app/public/phone.css`](../app/public/phone.css)의 끝에 있습니다. 360~429px이 기본이고, 359px까지는 여백과 글자를 줄이고 할 일 단추를 두 줄로, 430px부터는 지도와 제목을 키우고, 768px부터는 가운데에 휴대폰 폭으로 둡니다.', '',
  '## 첫 화면, 390×844에서 위에서부터', '', line(['위에서', '무엇', '크기', '글자']), line(Array(4).fill('---')), ...layout.map(o => line([`${o.top}px`, o.name, `${o.w}×${o.h}px`, o.font])), '', `할 일 단추까지 ${foot.top + foot.h}px이라 첫 화면(844px) 안에 들어옵니다.`, '',
  '## 눌러 본 것', '', ...tried.map(([what, ok]) => `- ${ok ? '됨' : '안 됨'}: ${what}`), ''].join('\n');
if (write) { writeFileSync(join(ROOT, 'docs', 'phone.md'), md); console.log('docs/phone.md 를 새로 썼다'); }
console.log(`- 폭 ${WIDTHS.length}가지에서 화면 ${PAGES.length}개: 가로 넘침 ${rows.filter(r => r.over > 0).length}곳, 44px보다 작은 칸 ${rows.reduce((n, r) => n + r.small.length, 0)}개, 가장 작은 글자 ${Math.min(...rows.map(r => r.tiny))}px, 가장 낮은 대비 ${Math.min(...rows.map(r => r.low))}:1`);
for (const [what, ok] of tried) console.log(`- ${ok ? '됨' : '안 됨'}: ${what}`);
if (bad.length) { console.log(`- 어긋난 곳 ${bad.length}건`); bad.slice(0, 30).forEach(b => console.log(`  - ${b}`)); process.exit(1); }
console.log('- 휴대폰 시험을 모두 지났다');
