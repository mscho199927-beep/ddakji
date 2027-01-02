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
// 첫 화면: 심사위원과 검색엔진이 읽는 HTML에 오늘의 딱지가 다 들어 있는지
const home = await (await get(`${SITE}/?t=${Date.now()}`)).text(), said = home.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const links = (home.match(/href="https:\/\/www\.genrank\.com\//g) ?? []).length, today = home.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
for (const [what, ok] of [['글자가 2,500자보다 적다', said.length >= 2500], ['GenRank.com 원본 링크가 20개보다 적다', links >= 20], ['휴대폰 규칙이 HTML 맨 앞에 없다', /^[\s\S]{0,1500}?<style[^>]*>[^<]*폭마다 바뀌는 배치/.test(home)], ['딱지를 넘기는 단추가 없다', said.includes('딱지 넘기기')], ['뜯으면, 넘기면 어떻게 되는지 없다', said.includes('뜯으면 친구에게 가고, 넘기면 낼 값과 길찾기가 나와요')], ['이번 주 딱지 값이 없다', /많게는 ?[\d억, ]+만 원/.test(said)], ['넘기기 전인데 딱지 뒷면이 들어 있다', !home.includes('aria-label="넘긴 딱지"')], ['캘린더 링크가 없다', home.includes('calendar.google.com')], ['보내기 링크가 없다', home.includes('sent=1')], ['안 될 때의 말이 없다', said.includes('지도를 불러오지 못했어요') && said.includes('다시 불러오기')]]) if (!ok) bad.push(`첫 화면: ${what}`);
console.log(`- 첫 화면: "${today}" 글자 ${said.length.toLocaleString()}자, GenRank.com 원본 링크 ${links}개`);
for (const f of ['/sitemap.xml', '/robots.txt', '/phone.css']) { const r = await get(SITE + f); if (!r.ok) bad.push(`${f} ${r.status}`); console.log(`- ${f} ${r.ok ? '열림' : r.status}`); }
const cut = await get(`${SITE}/data/${TAG}/lines.pack`, { headers: { Range: 'bytes=0-99' } }), got = cut.ok ? (await cut.arrayBuffer()).byteLength : 0;
if (cut.status !== 206 || got !== 100) bad.push(`묶음 파일을 조각으로 못 받는다 (${cut.status}, ${got})`);
console.log(`- 묶음 파일 조각 받기 ${cut.status}, ${got}바이트`);
if (bad.length) { console.error('\n문제:\n' + bad.map(b => `- ${b}`).join('\n')); process.exit(1); }
console.log('\n올린 사이트가 모두 제대로 열린다.');
