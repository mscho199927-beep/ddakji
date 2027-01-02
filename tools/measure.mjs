// 화면 안에서 도는 자. 브라우저에 그대로 넘겨 돌린다: 가로 넘침, 누르는 칸, 글자 크기, 대비, 흔한 모양, 글줄.
// tools/phone-check.mjs 가 여섯 폭에서 아홉 화면을 이 자로 잰다.
export const measure = () => {
  for (const a of document.getAnimations()) try { a.finish(); } catch { /* 끝이 없는 움직임은 그대로 둔다 */ }      // 딱지가 붙는 중에 재면 기운 글줄끼리 겹쳐 보인다. 움직임을 끝까지 보내고 잰다
  const seen = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0 && el.checkVisibility() && !el.closest('[hidden],[aria-hidden="true"],.maplibregl-ctrl,.maplibregl-canvas-container,.sr'); };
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
  const range = document.createRange(), lines = { '잘린 글자': [], '겹친 글자': [], '틀 밖으로 나간 글자': [], '한 글자씩 세로로 선 글': [], '한두 글자만 남은 줄': [], '갈라진 금액과 날짜': [], '부호와 떨어진 조사': [], '가운뎃점만 남은 줄 끝': [] }, drawn = [], say = s => s.trim().replace(/\s+/g, ' ').slice(0, 24);
  const rowsOf = rects => { const out = []; for (const r of [...rects].filter(r => r.width >= 1 && r.height >= 1).sort((a, b) => b.height - a.height)) { const l = out.find(o => Math.min(o.b, r.bottom) - Math.max(o.t, r.top) > r.height / 2); if (l) { l.l = Math.min(l.l, r.left); l.r = Math.max(l.r, r.right); } else out.push({ t: r.top, b: r.bottom, l: r.left, r: r.right }); } return out.sort((a, b) => a.t - b.t); };
  const veiled = (el, rects) => { for (let e = el, n = 0; e && n < 4; e = e.parentElement, n++) { if (/hidden|clip/.test(getComputedStyle(e).overflowY)) { const b = e.getBoundingClientRect(); if (rects.every(r => r.top >= b.bottom - 1 || r.bottom <= b.top + 1)) return true; } } return false; };      // 자리가 모자라 통째로 숨은 말(머리줄의 한마디)은 보이지 않는 글이다
  const stuck = el => { for (let e = el; e; e = e.parentElement) if (/fixed|sticky/.test(getComputedStyle(e).position)) return true; return false; };
  const block = el => { let e = el; while (e && /^inline/.test(getComputedStyle(e).display)) e = e.parentElement; return e; };
  const framed = el => { for (let e = el, n = 0; e && n < 5; e = e.parentElement, n++) { const s = getComputedStyle(e); if (s.display !== 'inline' && (rgb(s.backgroundColor).a > 0.1 || ['Top', 'Left'].every(k => parseFloat(s[`border${k}Width`]) > 0))) return e; } return null; };
  const one = (t, i) => { range.setStart(t, i); range.setEnd(t, i + 1); return [...range.getClientRects()].filter(r => r.height > 1).at(-1); }, split = (a, b) => !!a && !!b && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) < Math.min(a.height, b.height) / 2;
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); let before = null;      // before: 같은 덩어리에서 바로 앞에 나온 글자
  for (let t = texts.nextNode(); t; t = texts.nextNode()) {
    if (t.nodeType === 1) { if (t.tagName === 'BR') before = null; continue; }
    const el = t.parentElement, s = t.textContent; if (!s || !el || el.closest('script,style,svg,.mid') || !seen(el)) continue;
    const home = block(el), flat = s.replace(/[\u2060\s]/g, ' ');
    // 닫는 부호와 그 뒤의 조사, 말과 말 사이의 가운뎃점. 글이 여러 조각으로 나뉘어 있어도 앞 조각의 끝 글자와 견준다
    for (const m of flat.matchAll(/\S/g)) {
      const i = m.index, c = flat[i], gap = before?.t === t ? flat.slice(before.i + 1, i).length > 0 && /\s/.test(s.slice(before.i + 1, i)) : before?.space || /^\s/.test(s);
      if (before && before.home === home) {
        if (/[)’”\]]/.test(before.c) && /[가-힣]/.test(c) && !gap && split(one(before.t, before.i), one(t, i))) lines['부호와 떨어진 조사'].push(say(s.slice(Math.max(0, i - 8), i + 8)));
        if ((c === '·' || before.c === '·') && gap && !el.closest('.quote p,.said-q') && split(one(before.t, before.i), one(t, i))) lines['가운뎃점만 남은 줄 끝'].push(say(s.slice(Math.max(0, i - 10), i + 10)));
      }
      before = { t, i, c, home, space: false };
    }
    if (before?.t === t) before.space = /\s$/.test(s); else if (before && /\s/.test(s)) before.space = true;
    if (!s.trim()) continue;
    range.selectNodeContents(t); const rects = [...range.getClientRects()].filter(r => r.width > 2); if (rects.length && veiled(el, rects)) continue;
    const held = stuck(el), rows = rowsOf(rects);
    for (const r of rects) drawn.push({ t0: t, held, s, l: r.left, r: r.right, t: r.top, b: r.bottom });
    for (let e = el, n = 0; e && n < 4; e = e.parentElement, n++) { const edge = e.getBoundingClientRect(); if (/hidden|clip/.test(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 1 && rects.some(r => r.right > edge.right + 1 && r.left < edge.right)) { lines['잘린 글자'].push(say(s)); break; } }
    const pull = el.closest('.dots')?.getBoundingClientRect(); if (pull && rects.some(r => r.left < pull.left + 11)) lines['잘린 글자'].push(say(s));      // .dots는 왼쪽 12px을 오려 줄 첫머리의 점을 감춘다. 글이 거기 걸리면 첫 글자가 잘린다
    const frame = framed(el)?.getBoundingClientRect(); if (frame && rects.some(r => r.left < frame.left - 1 || r.right > frame.right + 1 || (r.top + r.bottom) / 2 < frame.top || (r.top + r.bottom) / 2 > frame.bottom)) lines['틀 밖으로 나간 글자'].push(say(s));
    if (rows.length >= 3 && s.trim().length / rows.length <= 2 && getComputedStyle(el).writingMode === 'horizontal-tb') lines['한 글자씩 세로로 선 글'].push(say(s));
    for (const m of s.matchAll(/\d[\d,.]*(?:억 [\d,]+만 원|만 [\d,]*원|만 원|원|분|m)|\d+월 \d+일|\d{4}-\d\d-\d\d/g)) { range.setStart(t, m.index); range.setEnd(t, m.index + m[0].length); if (rowsOf(range.getClientRects()).length > 1) lines['갈라진 금액과 날짜'].push(say(s.slice(Math.max(0, m.index - 8)))); }
  }
  for (const el of document.body.querySelectorAll('*')) {
    if (el.closest('script,style,svg') || getComputedStyle(el).display === 'inline' || ![...el.childNodes].some(t => t.nodeType === 3 && t.textContent.trim()) || !seen(el)) continue;
    range.selectNodeContents(el); const ls = rowsOf(range.getClientRects()), last = ls.at(-1); if (ls.length > 1 && last.r - last.l < parseFloat(getComputedStyle(el).fontSize) * 1.7) lines['한두 글자만 남은 줄'].push(say(el.textContent.slice(-24)));
  }
  drawn.forEach((a, i) => { for (let j = i + 1; j < drawn.length; j++) { const b = drawn[j]; if (a.held === b.held && Math.min(a.r, b.r) - Math.max(a.l, b.l) > 2 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 4 && a.t0 !== b.t0) lines['겹친 글자'].push(`${say(a.s)} × ${say(b.s)}`); } });
  return { lines, words: drawn.length, asks: [...(window.asked ?? []), ...[...document.querySelectorAll('dialog[open],[role="dialog"],[role="alertdialog"]')].map(name)], common, looked, over: document.documentElement.scrollWidth - innerWidth, tall: document.documentElement.scrollHeight, taps: taps.length, small, short: Math.round(Math.min(...taps.map(el => area(el).height))), inputs, sizes, inks, low: +low.toFixed(1), lowAt };
};
