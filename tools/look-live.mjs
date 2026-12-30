// 올린 사이트를 바깥에서 열어 본다: 페이지가 열리는지, 제목·출처·공유 그림이 있는지, 묶음 파일을 조각으로 받을 수 있는지.
//   node tools/look-live.mjs [사이트 주소]
import { readdirSync, readFileSync } from 'node:fs';
const SITE = (process.argv[2] || process.env.SITE_URL || 'https://mscho199927-beep.github.io/ddakji').replace(/\/$/, ''), TAG = process.env.DATA_TAG || '20260930';
const week = readdirSync('data/genrank').filter(d => /^20\d\d-/.test(d)).sort().at(-1);
const wait = ms => new Promise(r => setTimeout(r, ms)), bad = [];
async function get(url, init) {                                   // 갓 올린 뒤에는 잠깐 안 열릴 때가 있어 몇 번 다시 해 본다
  for (let i = 0; ; i++) {
    try { const r = await fetch(url, init); if (r.ok || i >= 4) return r; } catch (e) { if (i >= 4) return { ok: false, status: String(e?.cause?.code || e) }; }
    await wait(5000 * (i + 1));
  }
}
const meta = (html, name) => html.match(new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`))?.[1]?.replace(/&amp;/g, '&');
const pages = ['/', '/r/', '/r/seoul-jung/', '/q/places-dining-chinese--seoul-jung/', `/e/${encodeURIComponent('오구반점-seoul-jung')}/`, `/w/${week}/`, '/search/', '/method/'];
for (const p of pages) {
  const r = await get(`${SITE}${p}?t=${Date.now()}`); if (!r.ok) { bad.push(`${p} ${r.status}`); console.log(`- ${decodeURIComponent(p)} 안 열림 (${r.status})`); continue; }
  const html = await r.text(), title = html.match(/<title>([^<]*)/)?.[1], og = meta(html, 'og:image'), pic = og ? await get(og) : null, size = pic?.ok ? (await pic.arrayBuffer()).byteLength : 0;
  if (!title || !meta(html, 'description')) bad.push(`${p} 제목이나 설명이 없다`);
  if (!html.includes('GenRank.com')) bad.push(`${p} 출처가 없다`);
  if (size < 4000) bad.push(`${p} 공유 그림이 안 열린다 (${og})`);
  if (/name="robots" content="[^"]*noindex/.test(html)) bad.push(`${p} 검색을 막고 있다`);
  console.log(`- ${decodeURIComponent(p)} 열림: ${title} (공유 그림 ${(size / 1024).toFixed(0)}KB)`);
}
for (const f of ['/sitemap.xml', '/robots.txt']) { const r = await get(SITE + f); if (!r.ok) bad.push(`${f} ${r.status}`); console.log(`- ${f} ${r.ok ? '열림' : r.status}`); }
const cut = await get(`${SITE}/data/${TAG}/lines.pack`, { headers: { Range: 'bytes=0-99' } }), got = cut.ok ? (await cut.arrayBuffer()).byteLength : 0;
if (cut.status !== 206 || got !== 100) bad.push(`묶음 파일을 조각으로 못 받는다 (${cut.status}, ${got})`);
console.log(`- 묶음 파일 조각 받기 ${cut.status}, ${got}바이트`);
if (bad.length) { console.error('\n문제:\n' + bad.map(b => `- ${b}`).join('\n')); process.exit(1); }
console.log('\n올린 사이트가 모두 제대로 열린다.');
