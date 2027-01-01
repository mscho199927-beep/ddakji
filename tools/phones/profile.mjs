// 올린 사이트를 느린 휴대폰처럼(CPU 4분의 1) 열면서, 첫 15초 동안 어떤 코드가 시간을 쓰는지 적는다. 결과는 크롬 개발자 도구의 Performance에서 열 수 있다.
// 쓰는 법: node tools/phones/profile.mjs <저장할 폴더>      (npm i --no-save chrome-launcher 를 먼저)
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch } from 'chrome-launcher';

const SITE = process.env.SITE_URL || 'https://mscho199927-beep.github.io/ddakji', OUT = process.argv[2];
mkdirSync(OUT, { recursive: true });
for (const [name, path] of [['home', '/'], ['store', `/e/${encodeURIComponent('오구반점-seoul-jung')}/`]]) {
  const chrome = await launch({ chromeFlags: ['--headless=new', '--no-sandbox', '--window-size=412,823'] }), tab = (await (await fetch(`http://127.0.0.1:${chrome.port}/json`)).json()).find(t => t.type === 'page');
  const ws = new WebSocket(tab.webSocketDebuggerUrl), wait = new Map(), tasks = []; let n = 0;
  await new Promise(ok => { ws.onopen = ok; });
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)?.(d.result ?? d); wait.delete(d.id); } };
  const cdp = (method, params = {}) => new Promise(ok => { const id = ++n; wait.set(id, ok); ws.send(JSON.stringify({ id, method, params })); });
  await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Profiler.enable'); await cdp('Profiler.setSamplingInterval', { interval: 250 });
  await cdp('Emulation.setDeviceMetricsOverride', { width: 412, height: 823, deviceScaleFactor: 1.75, mobile: true }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true }); await cdp('Emulation.setCPUThrottlingRate', { rate: 4 });
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__long = []; new PerformanceObserver(l => l.getEntries().forEach(e => window.__long.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ type: "longtask", buffered: true });' });
  await cdp('Profiler.start'); await cdp('Page.navigate', { url: SITE + path }); await new Promise(ok => setTimeout(ok, 15000));
  const { profile } = await cdp('Profiler.stop'), long = (await cdp('Runtime.evaluate', { expression: 'JSON.stringify(window.__long)', returnByValue: true })).result.value;
  writeFileSync(join(OUT, `profile-${name}.cpuprofile`), JSON.stringify(profile)); tasks.push(...JSON.parse(long));
  console.log(`- ${name}: 50ms 넘는 일 ${tasks.length}개, 넘친 시간 ${tasks.reduce((a, [, d]) => a + d - 50, 0)}ms`, JSON.stringify(tasks));
  ws.close(); await chrome.kill();
}
