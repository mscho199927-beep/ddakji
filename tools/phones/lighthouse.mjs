// 올린 사이트를 구글 Lighthouse의 휴대폰 기준(느린 4G, 4분의 1 빠르기의 CPU)으로 잰다. 쪽마다 세 번 재고 가운데 값을 적는다.
//   지도를 그리려면 그래픽 장치가 있어야 해서 GitHub Actions의 맥에서 잰다. 없는 곳에서는 지도가 뜨지 않아 점수가 실제보다 높게 나온다.
// 쓰는 법: node tools/phones/lighthouse.mjs <저장할 폴더>      (npm i --no-save lighthouse chrome-launcher 를 먼저)
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch } from 'chrome-launcher';
import lighthouse from 'lighthouse';

const SITE = process.env.SITE_URL || 'https://mscho199927-beep.github.io/ddakji', OUT = process.argv[2], TIMES = 3;
const PAGES = [['첫 화면', '/'], ['가게', `/e/${encodeURIComponent('오구반점-seoul-jung')}/`], ['질문', '/q/places-dining--seoul-seocho/'], ['찾기', '/search/'], ['내 딱지', '/saved/']];
const KEYS = { performance: '성능', accessibility: '접근성', 'best-practices': '권장 사항', seo: '검색' }, out = [];
mkdirSync(OUT, { recursive: true });
for (const [name, path] of PAGES) {
  const got = [];
  for (let i = 0; i < TIMES; i++) {
    const chrome = await launch({ chromeFlags: ['--headless=new', '--no-sandbox'] }), r = await lighthouse(SITE + path, { port: chrome.port, onlyCategories: Object.keys(KEYS), logLevel: 'error' }); await chrome.kill(); got.push(r.lhr);
  }
  const mid = got.sort((a, b) => a.categories.performance.score - b.categories.performance.score)[TIMES >> 1], a = mid.audits;
  const row = { name, path, ...Object.fromEntries(Object.entries(KEYS).map(([k, t]) => [t, Math.round(mid.categories[k].score * 100)])), all: got.map(l => Math.round(l.categories.performance.score * 100)), FCP: a['first-contentful-paint'].displayValue, LCP: a['largest-contentful-paint'].displayValue, TBT: a['total-blocking-time'].displayValue, CLS: a['cumulative-layout-shift'].displayValue, version: mid.lighthouseVersion, at: mid.fetchTime };
  row.bad = ['accessibility', 'best-practices', 'seo'].flatMap(k => mid.categories[k].auditRefs.filter(x => x.weight > 0 && a[x.id].score !== null && a[x.id].score < 1).map(x => `${x.id}: ${a[x.id].title} ${JSON.stringify((a[x.id].details?.items ?? []).slice(0, 3)).slice(0, 400)}`));
  writeFileSync(join(OUT, `lighthouse-${out.length}.jpg`), Buffer.from(a['final-screenshot'].details.data.split(',')[1], 'base64'));          // 다 뜬 화면. 지도까지 그려진 채 쟀는지 눈으로 본다
  out.push(row); console.log(`- ${name} (${decodeURIComponent(path)}):`, JSON.stringify({ ...row, bad: undefined })); row.bad.forEach(b => console.log('    ', b));
  writeFileSync(join(OUT, `lighthouse-${PAGES.findIndex(p => p[1] === path)}.json`), JSON.stringify(mid));
}
writeFileSync(join(OUT, 'lighthouse.json'), JSON.stringify(out, null, 1));
