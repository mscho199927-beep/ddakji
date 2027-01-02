// 링크를 공유할 때 뜨는 그림(1200×630)을 굽는다. 화면과 같은 규칙으로 그린다: 흰 바탕, 검정 글자, 노란 딱지 한 장.
//   첫 화면, 지역 75곳, 질문 339개, 업종, 주별 딱지 값마다 한 장
//   AI 세 곳 넘게 추천한 가게는 가게 이름이 든 그림, 나머지 가게는 값(소방시설 8만 원 등)이 같은 가게끼리 한 장
// 쓰는 법: npm run og            (genrank:bake 뒤에 돌린다. 결과는 public/og)
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';
import { lineAmount } from '../lib/curb';
import { ZONE_NAME } from '../lib/fines';
import { fullRegion } from '../lib/groups';
import { OG_H, OG_NAMED, OG_W, ogHome, ogLeaf, ogQuestion, ogRegion, ogStore, ogWeek } from '../lib/share';
import type { SiteData, StoreLine, StorePage } from '../lib/site';
import { md } from '../lib/text';
import { LEAF_NAME } from '../lib/types';
import { RAW, ROOT, fmt, mb, readJson } from './lib';

const OUT = join(ROOT, 'public', 'og');
const FONTS = join(ROOT, 'node_modules', 'pretendard', 'dist', 'public', 'static');
const fontFiles = ['Pretendard-Medium.otf', 'Pretendard-Bold.otf', 'Pretendard-ExtraBold.otf'].map(f => join(FONTS, f));
const d = readJson<SiteData>(join(RAW, 'site', 'pages.json'));
const INK = '#0E0E10', SUB = '#565B64', DIM = '#6F747D', YELLOW = '#FFD91C';
const TICKET = 'M8 1.5h40A6.5 6.5 0 0 1 54.5 8v7a6 6 0 0 0 0 12v7a6.5 6.5 0 0 1-6.5 6.5H8A6.5 6.5 0 0 1 1.5 34v-7a6 6 0 0 0 0-12V8A6.5 6.5 0 0 1 8 1.5z';
const LOGO = '<g transform="rotate(-10 16 16)"><path d="M7 8.5h18a3 3 0 0 1 3 3v2.3a2.2 2.2 0 0 0 0 4.4v2.3a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-2.3a2.2 2.2 0 0 0 0-4.4v-2.3a3 3 0 0 1 3-3z" fill="#FFD91C" stroke="#0E0E10" stroke-width="2" stroke-linejoin="round"/><path d="M11.6 12.7l2 6.6 2.4-5.4 2.4 5.4 2-6.6" fill="none" stroke="#0E0E10" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M10.2 15.7h11.6" fill="none" stroke="#0E0E10" stroke-width="1.8" stroke-linecap="round"/></g>';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// 글자 폭 어림(1em 기준). 줄을 나누고 크기를 줄이는 데만 쓴다
const width = (s: string) => [...s].reduce((w, ch) => w + (/[가-힣ㄱ-ㆎ一-龥]/.test(ch) ? 0.88 : /[A-Z0-9%&@]/.test(ch) ? 0.66 : ch === ' ' ? 0.24 : /[.,'’·!|:;]/.test(ch) ? 0.3 : 0.56), 0);
// 한 줄에 들어가지 않으면 띄어쓴 자리에서 두 줄로 나누고, 그래도 넘치면 글자를 줄인다
function fit(s: string, size: number, room: number, min = 40): { lines: string[]; size: number } {
  if (s.includes('\n')) { const lines = s.split('\n'); return { lines, size: Math.max(min, Math.min(size, Math.floor(room / Math.max(...lines.map(width))))) }; }       // 줄을 나눌 자리를 정해 준 글
  if (width(s) * size <= room) return { lines: [s], size };
  const words = s.split(' ');
  let best: string[] = [s];
  for (let i = 1; i < words.length; i++) {
    const two = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    if (Math.max(...two.map(width)) < Math.max(...best.map(width))) best = two;
  }
  const wide = Math.max(...best.map(width));
  return { lines: best, size: Math.max(min, Math.min(size, Math.floor(room / wide))) };
}

type Ticket = { small: string; big: string; look: 'has' | 'none' | 'ask' | 'maybe' };
type Card = { eyebrow?: string; title: string; sub: string; ticket: Ticket; foot?: string };
function svg(c: Card) {
  const t = fit(c.title, 76, 640), lead = Math.round(t.size * 1.22);
  const block = (c.eyebrow ? 46 : 0) + t.lines.length * lead + 58, top = 330 - block / 2;
  let y = top;
  const parts: string[] = [];
  if (c.eyebrow) { parts.push(`<text x="80" y="${y + 28}" font-size="30" font-weight="500" fill="${DIM}">${esc(c.eyebrow)}</text>`); y += 46; }
  for (const line of t.lines) { y += lead; parts.push(`<text x="78" y="${y - lead * 0.2}" font-size="${t.size}" font-weight="800" fill="${INK}" letter-spacing="-1.5">${esc(line)}</text>`); }
  parts.push(`<text x="80" y="${y + 50}" font-size="34" font-weight="500" fill="${SUB}">${esc(c.sub)}</text>`);
  const look = { has: [YELLOW, INK, ''], maybe: ['#FFFBE6', INK, '4 3'], none: ['#F1F3F5', '#C4C8CF', ''], ask: ['#FFFFFF', '#9CA1AA', '4 3'] }[c.ticket.look];
  const S = 6.6, bigSize = Math.min(86, Math.floor(252 / width(c.ticket.big))), smallSize = Math.min(32, Math.floor(300 / width(c.ticket.small)));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_W}" height="${OG_H}" viewBox="0 0 ${OG_W} ${OG_H}" font-family="Pretendard">
<rect width="${OG_W}" height="${OG_H}" fill="#FFFFFF"/>
<g transform="translate(76 58) scale(1.7)">${LOGO}</g><text x="142" y="98" font-size="34" font-weight="800" fill="${INK}">딱지 값</text>
${parts.join('\n')}
<g transform="translate(940 322) rotate(-6)">
<g transform="scale(${S}) translate(-28 -21)"><path d="${TICKET}" fill="${look[0]}" stroke="${look[1]}" stroke-width="1.1"${look[2] ? ` stroke-dasharray="${look[2]}"` : ''}/></g>
<text x="0" y="-36" font-size="${smallSize}" font-weight="700" fill="${c.ticket.look === 'has' || c.ticket.look === 'maybe' ? INK : SUB}" text-anchor="middle">${esc(c.ticket.small)}</text>
<text x="0" y="52" font-size="${bigSize}" font-weight="800" fill="${c.ticket.look === 'has' || c.ticket.look === 'maybe' ? INK : SUB}" text-anchor="middle" letter-spacing="-2">${esc(c.ticket.big)}</text>
</g>
<text x="80" y="568" font-size="26" font-weight="500" fill="${DIM}">${esc(c.foot ?? `출처 GenRank.com · ${d.week} 측정`)}</text>
</svg>`;
}

const made = new Set<string>();
let bytes = 0;
async function save(name: string, card: Card) {
  if (made.has(name)) return;
  made.add(name);
  const png = new Resvg(svg(card), { font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Pretendard' } }).render().asPng();
  const small = await sharp(png).png({ palette: true, colours: 48, effort: 7 }).toBuffer();        // 색이 몇 가지뿐이라 팔레트로 줄인다
  bytes += small.length;
  writeFileSync(join(OUT, `${name}.png`), small);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const f = d.facts, one = Math.max(2, Math.round(f.placed / Math.max(1, f.near)));
const fined = (list: StoreLine[]) => list.filter(s => (s.door ?? 0) > 0 || s.curb).length;
const ticketOf = (s: StorePage): Ticket => {
  const a = s.door.amount;
  if (a === null) return { small: '위치 확인 안 됨', big: '?', look: 'ask' };
  if (a > 0 && s.door.kind) return s.door.kind === 'school' ? { small: '구역 안이면', big: `${a}만 원`, look: 'maybe' } : { small: s.door.kind === 'hydrant' ? `${ZONE_NAME.hydrant}, 최대` : ZONE_NAME[s.door.kind], big: `${a}만 원`, look: 'has' };
  if (s.door.curb) return { small: s.door.curb === 3 ? '주정차 금지 구간' : s.door.curb === 2 ? '황색 실선 길가' : '황색 점선 길가', big: `${lineAmount()}만 원`, look: 'has' };
  return { small: '가까운 금지 구역', big: '없음', look: 'none' };
};

await save(ogHome, { eyebrow: '맛집만 추천하고 주차 얘기는 쏙 뺀', title: 'AI 앞으로 끊는\n과태료 딱지', sub: '뜯은 조각은 친구에게, 고지서는 AI에게', ticket: { small: '받는 이 AI', big: '8만 원', look: 'has' } });
for (const r of d.regions) await save(ogRegion(r.slug), { eyebrow: fullRegion(r), title: `AI가 추천한 가게 ${fmt(r.stores)}곳`, sub: '가게 앞에 차 대도 되는지 미리 보기', ticket: { small: '앞에 과태료 자리', big: `${fmt(r.near)}곳`, look: r.near ? 'has' : 'none' } });
for (const q of Object.values(d.qs)) { const n = fined(q.stores), r = d.regions.find(x => x.slug === q.region.slug); await save(ogQuestion(q.slug), { eyebrow: r ? fullRegion(r) : q.region.name, title: `AI가 추천한 ${LEAF_NAME[q.leaf] ?? '가게'} ${q.stores.length}곳`, sub: '가게 앞에 차 대도 되는지 미리 보기', ticket: { small: '앞에 과태료 자리', big: `${n}곳`, look: n ? 'has' : 'none' } }); }
for (const l of d.leaves) { const b = f.byLeaf[l.key]; if (b) await save(ogLeaf(l.key), { eyebrow: '전국', title: `AI가 추천한 ${l.name} ${fmt(b.stores)}곳`, sub: '어느 지역으로 가세요?', ticket: { small: '앞에 과태료 자리', big: `${fmt(b.near)}곳`, look: 'has' } }); }
for (const [week, w] of Object.entries(d.weekFacts)) await save(ogWeek(week), { eyebrow: `${md(week)} 주의 딱지 값`, title: `${Math.max(2, Math.round(w.placed / Math.max(1, w.near)))}곳 중 1곳 앞에 과태료 자리`, sub: `AI가 알려 준 주차 금지 구역은 ${w.ban}번`, ticket: { small: '과태료 자리', big: `${fmt(w.near)}곳`, look: 'has' }, foot: `출처 GenRank.com · ${week} 측정` });
for (const s of Object.values(d.stores)) {
  const named = s.ai >= OG_NAMED, tk = ticketOf(s), hot = tk.look === 'has';                // hot: 앞이 딱지 자리인 가게. 친구에게 보내면 대화창에 이 그림이 먼저 뜬다
  await save(ogStore(s), { eyebrow: named ? [LEAF_NAME[s.leaf], s.where.split(' ').slice(0, 2).join(' ') || s.region.name].filter(Boolean).join(' · ') : undefined, title: named ? (hot ? `${s.name} 앞` : s.name) : hot ? 'AI가 추천한 가게 앞\n차 대면 붙을 딱지' : 'AI가 추천한 가게, 앞에 차 대도 될까요?', sub: hot ? `추천한 AI ${s.ai}곳은 쏙 뺀 말이에요` : named ? `앞에 차 대도 될까요? · AI ${s.total}곳 중 ${s.ai}곳 추천` : `AI ${s.total}곳 중 ${s.ai}곳이 추천`, ticket: tk });
}
console.log(`- 공유 그림 ${fmt(made.size)}장, ${mb(bytes)} (${one}곳 중 1곳)`);
