// 시연 영상의 움직임. 모든 것은 시각 t(초) 하나로 정해진다. 같은 t를 그리면 늘 같은 그림이 나온다.
const $ = q => document.querySelector(q);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const at = (t, a, b) => clamp((t - a) / (b - a));                       // a초에 0, b초에 1
const out = u => 1 - (1 - u) ** 3, io = u => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2);
const mix = (a, b, u) => a + (b - a) * u;
document.querySelectorAll('.lm').forEach(e => { e.innerHTML = LOGO; });

let T, BITS;                                                             // T: timeline.json(대사와 장면의 때), BITS: AI의 답마다 주차를 말했는가
async function boot() {
  T = await (await fetch('/build/timeline.json')).json();
  BITS = await (await fetch('/build/answers.json')).json();
  await document.fonts.load('800 40px P'); await document.fonts.load('500 40px P'); await document.fonts.ready;
  shuffle(BITS.keys(), 7).forEach((i, k) => { RANK[i] = k; }); shuffle([...BITS.keys()].filter(i => BITS[i]), 21).forEach((i, k) => { LAST[i] = k; });
  town(); window.ready = true;
}
// 점이 찍히고 지워지는 차례. 늘 같은 순서로 섞는다
function shuffle(list, seed) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { seed = (seed * 1103515245 + 12345) % 2147483648; const j = Math.floor((seed / 2147483648) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// 첫 장면의 동네: 건물, 길, 노란 선. 색은 사이트의 지도와 같다
function town() {
  const b = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="#FBFCFD" stroke="#D3D7DD" stroke-width="2.5"/>`;
  $('#town').innerHTML = b(-60, 150, 270, 330) + b(250, 60, 230, 420) + b(530, 230, 620, 250) + b(530, -40, 330, 230) + b(900, -40, 250, 230) + b(1200, 96, 290, 384) + b(1530, 30, 250, 450) + b(1820, 160, 240, 320)
    + '<rect x="-10" y="532" width="1940" height="320" fill="#fff" stroke="#D9DCE1" stroke-width="3"/>'
    + '<path d="M-10 694H1930" stroke="#E1E4E8" stroke-width="7" stroke-dasharray="64 50"/>'
    + '<path d="M-10 842H1930" stroke="#A87400" stroke-width="14"/><path d="M-10 842H1930" stroke="#FFC400" stroke-width="8.5"/>';
}
const show = (sel, on, o = 1) => { const e = $(sel); e.style.display = on ? 'block' : 'none'; e.style.opacity = o; };
const rise = (e, u, d = 28) => { e.style.opacity = out(u); e.style.transform = `translateY(${((1 - out(u)) * d).toFixed(2)}px)`; };
// 문장: 줄마다 말하는 때에 떠오르고, 끝나면 함께 사라진다
function say(t, id) {
  const s = T.say[id], e = $('#s-' + id); if (!s) return;
  const gone = at(t, s.to - 0.22, s.to), on = t >= s.from && t < s.to;
  e.style.visibility = on ? 'visible' : 'hidden'; if (!on) return;
  e.style.opacity = 1 - gone;
  [...e.children].forEach((c, i) => rise(c, at(t, s.lines[i] ?? s.lines.at(-1), (s.lines[i] ?? s.lines.at(-1)) + 0.42)));
}

function hook(t) {
  const slap = T.slap, x = mix(-420, 800, out(at(t, 0.2, slap - 1.7))), y = 655;
  $('#car').innerHTML = `<g transform="translate(${x.toFixed(1)} ${y + 8}) rotate(90) scale(6) translate(-14 -26)" opacity="0.1"><rect x="2.5" y="1.2" width="23" height="49.6" rx="8.5" fill="#0E0E10"/></g><g transform="translate(${x.toFixed(1)} ${y}) rotate(90) scale(6) translate(-14 -26)">${CAR}</g>`;
  $('#zone').setAttribute('opacity', at(t, slap - 0.06, slap + 0.12));
  const u = at(t, slap - 0.13, slap + 0.02), s = u < 1 ? mix(2.2, 0.93, u ** 2) : 1 - 0.07 * Math.exp(-(t - slap) * 13) * Math.cos((t - slap) * 32);
  const k = $('#slap'); k.style.left = '1244px'; k.style.top = '590px'; k.style.opacity = u > 0 ? Math.min(1, u * 2.4) : 0; k.style.transform = `rotate(${mix(-19, -7, Math.min(1, u)).toFixed(2)}deg) scale(${s.toFixed(4)})`;
  const q = t > slap ? 14 * Math.exp(-(t - slap) * 9) : 0;
  $('#hook svg.town').style.transform = `translate(${(Math.sin((t - slap) * 70) * q).toFixed(2)}px, ${(Math.cos((t - slap) * 57) * q).toFixed(2)}px) scale(1.02)`;
  ['h1', 'h2', 'h3'].forEach(id => say(t, id));
}

// 답 하나가 점 하나. 2,034개를 찍고, 주차를 말한 답만 남기고, 금지 구역을 알려 준 답을 찾는다. 하나씩 지워지다 하나도 남지 않는다
const COLS = 84, PITCH = 20.2, X0 = 122, Y0 = 350, RANK = [], LAST = [];
function fact(t) {
  const c = $('#fact canvas').getContext('2d'), F = T.fact, n = BITS.length, said = BITS.reduce((a, b) => a + b, 0);
  c.setTransform(4 / 3, 0, 0, 4 / 3, 0, 0); c.clearRect(0, 0, 1920, 1080);
  const u1 = at(t, F.count, F.full), u2 = io(at(t, F.park, F.park + 0.7)), u3 = at(t, F.ban, F.zero), shade = u => { const g = Math.round(mix(14, 226, u)); return g > 100 ? `rgb(${g},${g + 2},${g + 6})` : `rgb(${g},${g},${g + 2})`; };
  for (let i = 0; i < n; i++) {
    const pop = clamp(out(u1) * (n + 200) - RANK[i], 0, 200) / 200; if (!pop) continue;
    const x = X0 + (i % COLS) * PITCH, y = Y0 + Math.floor(i / COLS) * PITCH, gone = BITS[i] ? clamp(u3 * (said + 60) - LAST[i], 0, 60) / 60 : u2;
    c.beginPath(); c.arc(x, y, mix(0, 7.2, out(pop)), 0, 7); c.fillStyle = shade(gone); c.fill();
  }
  const v = u3 > 0 ? said * (1 - u3) : u2 > 0 ? mix(n, said, u2) : n * out(u1);
  $('#fact .num span').textContent = Math.round(v).toLocaleString('en-US');
  $('#fact .num').style.opacity = at(t, F.count - 0.05, F.count + 0.25);
  const z = at(t, F.zero, F.zero + 0.4); $('#fact .num').style.transform = `scale(${(1 + 0.3 * out(z)).toFixed(4)})`;
  const k = t >= F.ban ? 2 : t >= F.park ? 1 : 0, from = [F.count - 0.3, F.park, F.ban][k], lab = $('#fact .lab');
  lab.innerHTML = ['12월 마지막 주, AI 6곳이<br>맛집·카페 질문에 답한 횟수', '그중에<br>주차를 말한 답', '과태료나 주차 금지를<br>말한 답'][k];
  rise(lab, at(t, from, from + 0.4), 20);
}

// AI가 말하지 않은 딱지 값: 답이 하나도 남지 않은 그 자리에, 1분만 세워도 신고 대상인 가게마다 딱지가 한 장씩 붙으며 값이 올라간다
const STICK = [];
function bill(t) {
  const c = $('#bill canvas').getContext('2d'), B = T.bill, n = B.places, u = io(at(t, B.start, B.full));
  if (!STICK.length) shuffle([...Array(n).keys()], 5).forEach((i, k) => { STICK[i] = k; });
  c.setTransform(4 / 3, 0, 0, 4 / 3, 0, 0); c.clearRect(0, 0, 1920, 1080); c.lineWidth = 0.09;
  const ticket = new Path2D('M8 1.5h40A6.5 6.5 0 0 1 54.5 8v7a6 6 0 0 0 0 12v7a6.5 6.5 0 0 1-6.5 6.5H8A6.5 6.5 0 0 1 1.5 34v-7a6 6 0 0 0 0-12V8A6.5 6.5 0 0 1 8 1.5z');
  for (let i = 0; i < n; i++) {
    const pop = clamp(u * (n + 130) - STICK[i], 0, 130) / 130; if (!pop) continue;
    const s = 0.335 * mix(2.5, 1, out(pop)), a = (((i * 7919) % 13) - 6) * 0.022; c.save(); c.globalAlpha = Math.min(1, pop * 2.5);
    c.translate(X0 + (i % COLS) * PITCH, Y0 + Math.floor(i / COLS) * PITCH); c.rotate(a); c.scale(s, s); c.translate(-28, -21); c.fillStyle = '#FFD91C'; c.fill(ticket); c.lineWidth = 3.4; c.strokeStyle = '#0E0E10'; c.stroke(ticket); c.restore();
  }
  const v = Math.round(B.sum * u), man = (v % 10000).toLocaleString('en-US');
  $('#bill .num').innerHTML = v >= 10000 ? `${Math.floor(v / 10000)}<i>억</i>${man}<i>만 원</i>` : `${man}<i>만 원</i>`;
  $('#bill .num').style.opacity = $('#bill .pre').style.opacity = at(t, B.start - 0.05, B.start + 0.2);
  const k = t >= B.week ? 1 : 0, from = [T.scenes.bill.start + 0.1, B.week][k], lab = $('#bill .lab');
  lab.innerHTML = [`이번 주 추천 가게 ${n.toLocaleString('en-US')}곳은<br>앞에 1분만 세워도 신고 대상`, '12월 마지막 주<br>한 주치예요'][k];
  rise(lab, at(t, from, from + 0.4), 20);
}

function name(t) {
  const d = T.drop, u = at(t, d - 0.1, d + 0.34), m = $('#name .lm');
  say(t, 'name');
  $('#name .logo').style.visibility = t >= d - 0.1 ? 'visible' : 'hidden';
  m.style.transform = `rotate(${mix(-40, 0, out(u)).toFixed(2)}deg) scale(${(u < 1 ? mix(1.8, 1, out(u)) : 1).toFixed(4)})`; m.style.opacity = Math.min(1, u * 3);
  rise($('#name .logo span'), at(t, d, d + 0.45), 44); rise($('#name .tagline'), at(t, d + 0.35, d + 0.85), 28);
}

// 휴대폰 창. 휴대폰 한 대가 다 보이는 꼴(phone), 위쪽을 크게(big), 첫 화면의 지도와 딱지만 크게(card), 가게 화면의 지도만 크게(map) 사이를 이어서 바뀐다. crop은 찍은 화면에서 보여 줄 자리(css px)
const VIEW = {
  phone: { x: 1236, y: 44, w: 458, crop: [0, 0, 390, 844], r: 64, b: 11, drop: 30, dark: 0.17 },
  big: { x: 1184, y: 58, w: 596, crop: [0, 0, 390, 844], r: 78, b: 13, drop: 34, dark: 0.17 },
  card: { x: 806, y: 30, w: 1000, crop: [0, 184, 390, 398], r: 46, b: 0, drop: 20, dark: 0.1 },
  map: { x: 802, y: 128, w: 1000, crop: [0, 150, 390, 320], r: 46, b: 0, drop: 20, dark: 0.1 },
};
// 휴대폰을 내려치는 손: 살짝 들었다가 0.19초에 내려와 딱 멈추고, 천천히 제자리로 온다. [내려온 만큼, 기운 만큼]
function shove(t) {
  let y = 0, r = 0;
  for (const h of T.slaps) {
    const A = h.big ? 128 : 66, s = h.at - 0.03, up = -0.36 * A;
    if (t < s - 0.62 || t > s + 0.95) continue;
    if (t < s - 0.19) { const u = io(at(t, s - 0.62, s - 0.22)); y = up * u; r = -3.2 * u * (h.big ? 1 : 0.6); }
    else if (t < s) { const u = at(t, s - 0.19, s) ** 1.8; y = mix(up, A, u); r = mix(-3.2, 1.6, u) * (h.big ? 1 : 0.6); }
    else { const d = t - s, back = io(at(d, 0.22, 0.95)); y = A * (1 - back) - (h.big ? 17 : 8) * Math.exp(-d * 20) * Math.sin(d * 70); r = 1.6 * (1 - back) * (h.big ? 1 : 0.6); }
  }
  return [y, r];
}
let shown = '';
async function phone(t) {
  const n = T.view.findLastIndex(v => v.at <= t), A = VIEW[T.view[Math.max(0, n - 1)].to], B = VIEW[T.view[n].to], z = n ? io(at(t, T.view[n].at, T.view[n].at + (T.view[n].sec ?? 0.8))) : 1, v = q => mix(A[q], B[q], z), c = i => mix(A.crop[i], B.crop[i], z);
  // 지금 보여 줄 장면과 그 안의 시각. play의 한 줄은 [영상 시각, 장면 이름, 장면 안의 시각]이고 같은 장면끼리는 그 사이를 고르게 잇는다
  let i = T.play.findLastIndex(p => p[0] <= t); if (i < 0) i = 0;
  const p = T.play[i], q = T.play[i + 1], s = q && q[1] === p[1] ? mix(p[2], q[2], at(t, p[0], q[0])) : p[2];
  const w = v('w'), k = w / c(2), b = v('b'), s0 = T.scenes.demo.start, enter = out(at(t, s0, s0 + 0.8)), [dy, turn] = shove(t);
  const G = T.swap, gone = at(t, G - 0.24, G), come = at(t, G, G + 0.42), side = t < G ? 820 * gone ** 2 : 820 * (1 - out(come));            // 보낸 휴대폰이 나가고 받은 휴대폰이 들어온다
  const x = v('x') + side, y = v('y') + (1 - enter) * 1100 + dy, U = T.stand, lie = io(at(t, U.lay, U.lay + 0.6)), e = at(t, U.up, U.over), up = e < 0.5 ? 2 * e * e : 1 - (2 - 2 * e) ** 2 / 2, flat = 60 * lie * (1 - up);
  const win = $('#win').style; win.left = x - b + 'px'; win.top = y - b + 'px'; win.width = w + 2 * b + 'px'; win.height = c(3) * k + 2 * b + 'px';
  win.borderRadius = v('r') + 'px'; win.borderWidth = b + 'px'; win.boxShadow = `0 ${v('drop')}px 90px rgba(14,14,16,${v('dark')})`; win.borderColor = p[1] === 'sent' ? '#A9AFB9' : '#0E0E10';
  win.transform = flat ? `perspective(1900px) translateY(${(-52 * flat / 60).toFixed(2)}px) rotateX(${flat.toFixed(3)}deg)` : turn ? `rotate(${turn.toFixed(3)}deg)` : 'none';
  const img = $('#shot'); img.style.transform = `scale(${k}) translate(${-c(0)}px, ${-c(1)}px)`;
  const f = clamp(Math.round(s * 30), 0, T.clips[p[1]] - 1), file = `/frames/${p[1]}/${String(f + 1).padStart(5, '0')}.jpg`;
  if (file !== shown) { img.src = file; shown = file; await img.decode(); }
  bang(t, x, y - dy, w, c(3) * k);
  const R = T.ring, on = Math.min(at(t, R.at, R.at + 0.25), 1 - at(t, R.end - 0.25, R.end)), g = $('#ring').style, pad = 12 + 6 * (1 - out(at(t, R.at, R.at + 0.4)));      // 원본 링크에 두르는 테두리
  g.opacity = on; g.left = x + (R.box[0] - c(0)) * k - pad + 'px'; g.top = y + (R.box[1] - c(1)) * k - pad + 'px'; g.width = R.box[2] * k + 2 * pad + 'px'; g.height = R.box[3] * k + 2 * pad + 'px';
}
// 딱 멈출 때 휴대폰 옆으로 튀는 짧은 선
function bang(t, x, y, w, h) {
  let d = '';
  for (const s of T.slaps) {
    const u = at(t, s.at - 0.03, s.at + (s.big ? 0.36 : 0.26)); if (u <= 0 || u >= 1) continue;
    const A = s.big ? 128 : 66, far = mix(16, s.big ? 74 : 44, out(u)), long = (s.big ? 46 : 26) * (1 - u ** 2), foot = Math.min(1010, y + h + A) - 60;
    for (const side of [-1, 1]) for (const [k, a] of (s.big ? [[0, 0.12], [1, -0.2], [2, -0.52]] : [[0, 0.05], [1, -0.35]])) {
      const x0 = (side < 0 ? x - 11 : x + w + 11) + side * far * Math.cos(a), y0 = foot - k * 92 + far * Math.sin(a); d += `M${x0.toFixed(1)} ${y0.toFixed(1)}l${(side * long * Math.cos(a)).toFixed(1)} ${(long * Math.sin(a)).toFixed(1)}`;
    }
  }
  $('#bang').innerHTML = d ? `<path d="${d}" stroke="#0E0E10" stroke-width="11" stroke-linecap="round" fill="none"/>` : '';
}
async function demo(t) {
  await phone(t);
  for (const e of document.querySelectorAll('#demo .say')) { e.style.transform = 'translateY(-50%)'; say(t, e.id.slice(2)); }
}
function outro(t) {
  const s = T.scenes.outro.start;
  ['.logo', '.tagline', '.url', '.credit'].forEach((q, i) => { const e = $('#outro ' + q), a = Math.max(s + 0.28 + i * 0.13, q === '.tagline' ? T.outroSay : 0), u = at(t, a, a + 0.5); e.style.opacity = out(u); const y = ((1 - out(u)) * 30).toFixed(2); e.style.transform = q === '.url' ? `translate(-50%, ${y}px)` : `translateY(${y}px)`; });
}

const DRAW = { hook, fact, bill, name, demo, outro };
async function draw(t) {
  for (const [id, s] of Object.entries(T.scenes)) {
    const on = t >= s.start && t < s.end; show('#' + id, on, s.fade ? at(t, s.start, s.start + s.fade) : 1); $('#' + id).style.zIndex = s.z;
    if (on) await DRAW[id](t);
  }
  show('#src', t >= T.source[0] && t < T.source[1]); show('#src2', t >= T.source[1] && t < T.source[2]);
}
boot();
