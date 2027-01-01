// 꾸밈 파일에 정해 둔 값만 있는지 본다. 하나라도 다르면 실패해서 배포가 멈춘다. 정한 값과 까닭은 app/public/phone.css 맨 위에 있다.
//   글자 크기 여섯 가지 · 굵기 셋 · 줄 간격 둘 · 여백은 4의 배수 · 색은 맨 위에 이름 붙인 것만
// 쓰는 법: npm run check:style
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const APP = join(import.meta.dirname, '..', 'app'), read = (...p: string[]) => readFileSync(join(APP, ...p), 'utf8');
const SIZE = new Set(['42px', 'var(--title)', '20px', '16px', '14px', '12px', 'inherit']), TITLE = new Set(['24px', '27px', '30px']), WEIGHT = new Set(['800', '600', '400']), LINE = new Set(['1.5', '1.3', '1', '31px']);      // 1은 딱지의 값, 31px은 [딱지 넘기기] 알약의 높이
const bad: string[] = [], n = { size: 0, weight: 0, gap: 0, color: 0 }, steps = new Map<number, number>();
const four = (where: string, px: number) => { n.gap++; steps.set(Math.abs(px), (steps.get(Math.abs(px)) ?? 0) + 1); if (px % 4) bad.push(`${where}: 여백 ${px}px은 4의 배수가 아니다`); };

for (const file of ['public/phone.css', 'app/globals.css']) {
  const css = read(...file.split('/')).replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\("[^"]*"\)/g, '').replace(/var\(--(?:len|up|down|side), \d+px\)/g, '');      // 설명, 그림, 차의 크기(지도 배율을 따라간다)는 뺀다
  for (const [, where, body] of css.matchAll(/([^{};]+)\{([^{}]*)\}/g)) for (const line of body!.split(';')) {
    const [, name, value] = /^\s*([\w-]+)\s*:\s*([\s\S]+?)\s*$/.exec(line) ?? [], at = `${file} ${where!.trim().slice(0, 50)}`; if (!name || !value) continue;
    if (name === 'font-size') { n.size++; if (!SIZE.has(value)) bad.push(`${at}: 글자 ${value}`); }
    if (name === '--title' && !TITLE.has(value)) bad.push(`${at}: 제목 ${value}`);
    if (name === 'font-weight') { n.weight++; if (!WEIGHT.has(value)) bad.push(`${at}: 굵기 ${value}`); }
    if (name === 'line-height' && !LINE.has(value)) bad.push(`${at}: 줄 간격 ${value}`);
    if (/^(?:margin|padding|gap|row-gap|column-gap)(?:-\w+)*$|^--pad$/.test(name)) for (const [px] of value.matchAll(/-?[\d.]+(?=px)/g)) four(at, +px);
    for (const [hex] of value.matchAll(/#[0-9a-f]{3,8}\b/gi)) { n.color++; if (where!.trim() !== ':root' && hex.toLowerCase() !== '#fff' && !where!.includes('.lamp')) bad.push(`${at}: 이름 없는 색 ${hex}`); }      // .lamp는 차 그림의 비상등
  }
}
// 화면 코드에 바로 적은 여백도 같은 자로 잰다
const walk = (dir: string): string[] => readdirSync(join(APP, dir), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(`${dir}/${e.name}`) : e.name.endsWith('.tsx') ? [`${dir}/${e.name}`] : []);
for (const file of [...walk('app'), ...walk('components')]) for (const [, style] of read(...file.split('/')).matchAll(/style=\{\{([^}]*)\}\}/g)) {
  for (const [, px] of style!.matchAll(/(?:margin|padding|gap)\w*: (-?[\d.]+)/gi)) four(file, +px!);
  if (/fontSize|fontWeight|#[0-9a-f]{3}/i.test(style!)) bad.push(`${file}: 글자나 색을 화면 코드에 바로 적었다 {${style!.trim().slice(0, 60)}}`);
}

const RAW = join(APP, '..', 'raw'); mkdirSync(RAW, { recursive: true }); writeFileSync(join(RAW, 'style.json'), JSON.stringify(n));                  // README에 적은 수가 맞는지 tools/check-readme.ts 가 견준다
const often = [...steps].filter(([px]) => px).sort((a, b) => b[1] - a[1]);
console.log(`- 글자 크기 ${n.size}곳, 굵기 ${n.weight}곳, 여백 ${n.gap}곳을 봤다. 많이 쓴 여백: ${often.slice(0, 6).map(([px, c]) => `${px}px ${c}곳`).join(', ')}`);
if (bad.length) { console.log(`- 정하지 않은 값 ${bad.length}곳`); bad.slice(0, 40).forEach(b => console.log(`  - ${b}`)); process.exit(1); }
console.log('- 꾸밈 파일에 정해 둔 값만 있다');
