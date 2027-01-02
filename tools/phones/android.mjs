// 올린 사이트를 안드로이드의 크롬으로 열어 보고 찍는다. GitHub Actions의 안드로이드 에뮬레이터를 쓴다(진짜 안드로이드와 진짜 크롬이고, 손에 쥔 기기는 아니다).
//   휴대폰을 내려칠 때의 가속도를 에뮬레이터의 센서에 넣는다. 값은 안드로이드의 센서 장치와 크롬을 거쳐 사이트에 들어온다.
// 쓰는 법: node tools/phones/android.mjs <저장할 폴더>      (에뮬레이터가 켜진 뒤에)
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { homedir } from 'node:os';
import { join } from 'node:path';

const SITE = process.env.SITE_URL || 'https://mscho199927-beep.github.io/ddakji', OUT = process.argv[2], CHROME = 'com.android.chrome';
mkdirSync(OUT, { recursive: true });
const adb = (...a) => execFileSync('adb', a, { maxBuffer: 64e6 }), sh = (...a) => { try { return adb('shell', ...a).toString().trim(); } catch (e) { return `! ${String(e.stderr || e).slice(0, 200)}`; } };
const nap = ms => new Promise(ok => setTimeout(ok, ms)), say = (...a) => console.log(...a);
// 맨 앞에 있는 창이 크롬일 때만 찍는다. 에뮬레이터의 바탕 화면 앱이 느려져 뜨는 "응답 없음" 창 따위가 가리면 그 앱을 끄고 다시 본다
const front = () => sh('dumpsys window | grep mCurrentFocus').split('\n')[0].replace(/^.*? u\d+ |\}.*$/g, '');
let APP = CHROME;
const shot = async name => {
  for (let i = 0; i < 8 && !front().startsWith(APP); i++) { const top = front(); say('  가린 창', top); const app = top.match(/Not Responding: (\S+)/)?.[1]; if (app) sh('am', 'force-stop', app); await nap(2500); }
  const top = front(); writeFileSync(join(OUT, `android-${name}.png`), adb('exec-out', 'screencap', '-p')); say(`  찍음 ${name}`, top); return top;
};

// 화면이 꺼지지 않게, 크롬의 첫 안내와 알림·번역을 묻는 창이 뜨지 않게
say('-', sh('getprop', 'ro.product.model'), '안드로이드', sh('getprop', 'ro.build.version.release'), '크롬', sh('dumpsys', 'package', CHROME).match(/versionName=(\S+)/)?.[1], sh('wm', 'size'), sh('wm', 'density'));
sh('settings', 'put', 'system', 'screen_off_timeout', '1800000'); sh('settings', 'put', 'global', 'hide_error_dialogs', '1');
sh('pm', 'grant', CHROME, 'android.permission.POST_NOTIFICATIONS'); say('  한국어로', sh('cmd', 'locale', 'set-app-locales', CHROME, '--locales', 'ko-KR') || '됨');      // 알림과 번역을 묻는 창이 화면을 가리지 않게
sh('am', 'set-debug-app', '--persistent', CHROME); sh("echo 'chrome --disable-fre --no-default-browser-check --no-first-run --disable-features=Translate,TranslateUI --lang=ko-KR' > /data/local/tmp/chrome-command-line");
const visit = () => sh('am', 'start', '-a', 'android.intent.action.VIEW', '-d', `${SITE}/`, CHROME);
visit(); await nap(30000);

// 크롬의 개발자 도구로 화면 안을 재고 누른다. 처음 켜진 크롬이 주소를 놓치고 새 탭만 열 때가 있어, 사이트가 열릴 때까지 다시 연다
const find = async (port, socket, again) => { adb('forward', `tcp:${port}`, `localabstract:${socket}`); let t = []; for (let i = 0; i < 40 && !t.length; i++) { try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).filter(x => x.type === 'page' && x.url.startsWith(SITE)); } catch { /* 아직 */ } if (!t.length) { if (i % 8 === 7) again(); await nap(3000); } } say('- 열린 탭', JSON.stringify(t.map(x => x.url))); return t[0]; };
const wait = new Map(); let ws, n = 0;
const take = async tab => { ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; }); ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)?.(d); wait.delete(d.id); } }; await cdp('Runtime.enable'); await cdp('Page.enable'); };
const first = await find(9222, 'chrome_devtools_remote', visit); await nap(30000); const open = await shot('open');
const cdp = (method, params = {}) => new Promise(ok => { const id = ++n; wait.set(id, ok); ws.send(JSON.stringify({ id, method, params })); });
const run = async js => { const r = await cdp('Runtime.evaluate', { expression: `(() => { ${js} })()`, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result?.result?.value; };
const py = readFileSync(join(import.meta.dirname, 'iphone.py'), 'utf8'), MEASURE = py.split("MEASURE = r'''")[1].split("'''")[0], [POKE, BUBBLE] = ['POKE', 'BUBBLE'].map(k => py.split(`${k} = '''`)[1].split("'''")[0]), UNFOLD = py.split('UNFOLD = "')[1].split('"')[0];
const LINES = `const m = (${readFileSync(join(import.meta.dirname, '..', 'measure.mjs'), 'utf8').split('export const measure = ')[1].trim().replace(/;$/, '')})(); return { words: m.words, bad: Object.entries(m.lines).flatMap(([k, v]) => v.map(x => k + ': ' + x)) };`;      // 글줄을 보는 자는 폭마다 잴 때 쓰는 것 그대로다
const saw = { phone: sh('getprop', 'ro.product.model'), android: sh('getprop', 'ro.build.version.release'), chrome: sh('dumpsys', 'package', CHROME).match(/versionName=(\S+)/)?.[1], pages: {}, lines: {}, bubbles: [], front: { open } };
const look = async name => { const m = saw.pages[name] = await run(MEASURE); say(`  ${name}`, JSON.stringify({ ...m, text: undefined })); saw.front[name] = await shot(name); return m; };
const go = async (path, name, more = 12000) => { await cdp('Page.navigate', { url: SITE + path }); await nap(3000); for (let i = 0; i < 60 && !(await run('return !document.querySelector(".map-wrap") || !!document.querySelector(".map-wrap.live, .map-wrap:not(.tdy-map) canvas")')); i++) await nap(1000); await nap(more); return look(name); };

const lines = async name => { saw.lines[name] = await run(LINES); say(`  글줄 ${name}`, JSON.stringify(saw.lines[name])); }, page = async (path, name, more) => { await go(path, name, more); await run(UNFOLD); await nap(600); await lines(name); };      // 잘리거나 겹치거나 틀 밖으로 나가거나 세로로 선 글자

// 센서: 에뮬레이터의 콘솔에 가속도를 100분의 1초마다 넣는다
const tel = connect(5554, '127.0.0.1'); let heard = ''; tel.on('data', d => { heard += d; }); tel.on('error', e => say('! 센서 콘솔', e.message));
await nap(800); tel.write(`auth ${readFileSync(join(homedir(), '.emulator_console_auth_token'), 'utf8').trim()}\n`); await nap(400); tel.write('sensor status\n'); await nap(600); say('- 센서', heard.replace(/\s+/g, ' ').slice(-700));
const feel = s => tel.write(`sensor set acceleration ${[0, Math.sin(lean), Math.cos(lean)].map(u => (u * (9.81 + s)).toFixed(3)).join(':')}\n`);   // s: 위쪽으로 붙은 가속도(m/s²). 내려갈 때는 음수, 딱 멈출 때는 양수
let lean = 50 * Math.PI / 180;                                                                              // 화면을 얼굴 쪽으로 50도 세워 쥔 자세
const hold = async (ms, f) => { const t0 = performance.now(); for (let t = 0; t < ms; t = performance.now() - t0) { feel(f(t)); await nap(8); } };
const slap = async (speed) => { const go = speed / 0.17; await hold(1800, t => 0.25 * Math.sin(t / 90)); await hold(170, () => -go); await hold(60, () => speed / 0.06); await hold(700, t => 0.6 * Math.sin(t / 40) * Math.exp(-t / 150)); };
try {
  await take(first); await go('/', 'home');
  await run(`window.__m = []; addEventListener('devicemotion', e => { const a = e.acceleration, g = e.accelerationIncludingGravity; window.__m.push([Math.round(e.timeStamp), a && a.x == null ? null : a && [a.x, a.y, a.z].map(v => +v.toFixed(2)), g && g.x != null ? [g.x, g.y, g.z].map(v => +v.toFixed(2)) : null, e.interval]); })`);
  await hold(1500, () => 0); say('  가만히 들었을 때', JSON.stringify((await run('return window.__m')).slice(-3)), '|', await run('return document.querySelector(".tk").dataset.slap'));
  saw.slaps = [];
  // 약하게 치기는 센서가 값을 받는 때에 따라 모자라게 잡힐 때가 있어, 들썩일 때까지 다섯 번까지 친다. 들썩인 뒤에 세게 친다
  for (const [name, speed, times] of [['weak', 1.35, 5], ['slap', 2.3, 3]]) for (let i = 1; i <= times; i++) {
    await run('window.__m = []'); await slap(speed); await nap(900);
    const now = await run('return { back: !!document.querySelector(".tk.back"), tell: document.querySelector(".tk-foot small:not(.hint)")?.textContent ?? "", said: document.querySelector(".tdy-next")?.textContent ?? "" }'), m = await run('return window.__m'), one = { name, speed, ...now, n: m.length, tries: i };
    say(`  ${name} ${speed}m/s ${i}번째`, JSON.stringify(now), '받은 값', m.length, JSON.stringify(m.filter(x => x[2] && Math.abs(Math.hypot(...x[2]) - 9.81) > 3).slice(0, 16)));
    if (!(name === 'weak' ? now.tell : now.back) && i < times) continue;
    saw.slaps.push(one); if (now.back) await nap(7000); saw.front[name] = await shot(name); if (now.back) await look('turn'); break;          // 넘어갔으면 차가 주차장에 선 뒤에 찍는다
  }
  if (!saw.slaps.some(x => x.back)) { await run('document.querySelector(".tk-front .tk-turn").click()'); await nap(7000); await look('turn'); }
  await lines('turn');
  const STORE = '/e/' + encodeURIComponent('오구반점-seoul-jung') + '/'; await page(STORE + '?sent=1', 'sent'); await page(STORE, 'store'); await go(STORE, 'store');
  // [입체로 보기]를 누르고, 누워 있던 휴대폰을 천천히 세운다
  lean = 0.3; await hold(1500, () => 0); await run('[...document.querySelectorAll(".map-ui.r .chip")].at(-1)?.click()'); await nap(2500);
  for (; lean < 1.35; lean += 0.05) await hold(160, () => 0); await hold(6000, () => 0);
  saw.tilt = await run('return new Promise(ok => addEventListener("deviceorientation", e => ok([e.alpha, e.beta, e.gamma].map(v => v && Math.round(v))), { once: true }))'); say('  세웠을 때의 기울기', JSON.stringify(saw.tilt)); saw.front.tilt = await shot('tilt'); lean = 50 * Math.PI / 180;
  await page('/search/?q=' + encodeURIComponent('을지로'), 'search', 4000); await page('/saved/', 'saved', 3000); await page('/q/places-dining--seoul-seocho/', 'question', 3000);
  await go('/', 'ai0'); delete saw.pages.ai0; await run('document.querySelector(".tdy-do .soft").click()'); await nap(2000); saw.front.ai = await shot('ai'); await lines('ai');                    // [AI에게 사과받기]를 누르면 올라오는 창
  // 지도를 눌러 차를 여기저기 옮기고, 차 위의 말풍선이 한 줄로 제 틀 안에 드는지 본다
  await page('/', 'car0'); delete saw.pages.car0; saw.lines.home = saw.lines.car0; delete saw.lines.car0; let k = 0;
  for (const y of [0.1, 0.5, 0.9]) for (const x of [0.05, 0.35, 0.65, 0.95]) {
    const at = await run(POKE.replace('arguments[0]', x).replace('arguments[1]', y)); await nap(4500); const b = await run(BUBBLE); saw.bubbles.push({ at, ...(b ?? { text: null, bad: [] }) }); say('  말풍선', JSON.stringify(at), JSON.stringify(b));
    if (k++ % 4 === 1) saw.front[`car${(k - 2) / 4}`] = await shot(`car-${(k - 2) / 4}`);
  }
  await lines('car');
  // 딱지를 손가락으로 옆으로 당겨 뜯는다. 다 당긴 채로 한 번 찍고, 놓은 뒤에 안드로이드의 보내기 창이 떴는지 맨 앞의 창 이름으로 본다
  await go('/', 'tear0'); delete saw.pages.tear0;
  const r = await run('const b = document.querySelector(".tk-front .tk-r").getBoundingClientRect(); return [b.left + 60, b.top + 60]'), touch = (type, x, y) => cdp('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', ...r); for (let i = 1; i <= 24; i++) { await touch('touchMove', r[0] + i * 5, r[1] + i * 0.3); await nap(16); } await nap(1200);
  const pull = await run('return document.querySelector(".tk-front .tk-r").style.getPropertyValue("--pull")'); saw.front.tear = await shot('tear');
  await touch('touchEnd'); await nap(3500); const sheet = front(); writeFileSync(join(OUT, 'android-tear-sheet.png'), adb('exec-out', 'screencap', '-p')); saw.tear = { pull, sheet, said: await run('return document.querySelector(".tdy-next").textContent').catch(e => String(e).slice(0, 120)) }; say('  당겨 뜯기', JSON.stringify(saw.tear)); sh('input', 'keyevent', 'BACK'); await nap(1500);
  // 글자를 크게(1.3배) 해 둔 휴대폰에서, 메신저 같은 앱 안에서 열 때. 앱 안의 브라우저(WebView)는 휴대폰의 글자 크기를 따라 글자만 키운다
  APP = 'org.chromium.webview_shell'; sh('settings', 'put', 'system', 'font_scale', '1.3'); await nap(3000);
  const inside = () => sh('am', 'start', '-a', 'android.intent.action.VIEW', '-d', `${SITE}/`, '-n', `${APP}/.WebViewBrowserActivity`); say('  앱 안에서 열기', inside()); await nap(20000);
  const pid = sh('pidof', APP); if (!/^\d+$/.test(pid)) throw new Error(`앱 안의 브라우저가 없다: ${pid}`);
  const tab = await find(9223, `webview_devtools_remote_${pid}`, inside); if (!tab) throw new Error('앱 안의 브라우저에서 사이트를 찾지 못했다');
  const WIDE = 'const e = document.querySelector("h1"), c = document.createElement("canvas").getContext("2d"), s = getComputedStyle(e); const g = document.createElement("b"); g.textContent = "만 원"; g.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap;font:800 100px " + s.fontFamily; document.body.append(g); c.font = "800 100px " + s.fontFamily; const r = g.getBoundingClientRect().width / c.measureText("만 원").width; g.remove(); return +r.toFixed(2);';
  ws.close(); await take(tab); saw.big = { scale: 1.3, app: sh('dumpsys', 'package', 'com.google.android.webview').match(/versionName=(\S+)/)?.[1], pages: {} };
  for (const [path, name] of [['/', 'home'], [STORE, 'store'], ['/search/?q=' + encodeURIComponent('을지로'), 'search'], ['/saved/', 'saved'], ['/q/places-dining--seoul-seocho/', 'question']]) { const key = `big-${name}`; await page(path, key, 6000); saw.big.pages[name] = { grown: await run(WIDE), over: saw.pages[key].over, small: saw.pages[key].small, ...saw.lines[key] }; delete saw.pages[key]; delete saw.lines[key]; say('  글자를 키운', name, JSON.stringify(saw.big.pages[name])); }
  await go('/', 'big-turn'); await run('document.querySelector(".tk-front .tk-turn").click()'); await nap(7000); saw.front['big-turn'] = await shot('big-turn'); await lines('big-turn'); saw.big.pages.turn = { ...saw.lines['big-turn'] }; delete saw.lines['big-turn']; delete saw.pages['big-turn'];
} catch (e) { say('! 눌러 보기 실패:', e); saw.error = String(e).slice(0, 1500); }
writeFileSync(join(OUT, 'android.json'), JSON.stringify(saw, null, 1)); ws.close(); tel.end(); process.exit(0);
