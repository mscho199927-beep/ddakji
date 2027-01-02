// 녹화용 시계. 화면의 시간을 멈춰 두고 한 프레임씩 넘긴다. 그래야 느린 컴퓨터에서 찍어도 움직임이 끊기지 않는다.
// __film.live() 는 진짜 시간대로 흐르게(불러오는 동안), __film.hold() 는 멈춤, __film.tick(ms) 는 그만큼 넘김.
// __film.hand(…) 는 휴대폰을 내려치는 손, __film.stand(…) 는 휴대폰을 세우는 손. 휴대폰이 재는 센서 값으로 바꿔 화면에 넣는다. 화면은 진짜 센서가 보낸 것으로 안다.
(() => {
  const real = { now: performance.now.bind(performance), Date, every: setInterval.bind(window), raf: requestAnimationFrame.bind(window) };
  const born = Date.now();
  let t = 0, live = true, mark = real.now(), id = 1;
  const now = () => (live ? t + (real.now() - mark) : t);
  performance.now = now;
  window.Date = class extends real.Date { constructor(...a) { if (a.length) super(...a); else super(born + now()); } static now() { return born + now(); } };
  let frames = new Map(); const timers = new Map();
  window.requestAnimationFrame = fn => { frames.set(++id, fn); return id; };
  window.cancelAnimationFrame = i => { frames.delete(i); };
  window.setTimeout = (fn, ms = 0, ...a) => { timers.set(++id, { at: now() + Math.max(0, +ms || 0), fn, a }); return id; };
  window.setInterval = (fn, ms = 0, ...a) => { const e = Math.max(4, +ms || 0); timers.set(++id, { at: now() + e, fn, a, every: e }); return id; };
  window.clearTimeout = window.clearInterval = i => { timers.delete(i); };
  const run = (fn, ...a) => { try { typeof fn === 'function' ? fn(...a) : 0; } catch (e) { console.error(e); } };
  function pump() {
    const at = now();
    for (const [i, x] of [...timers].sort((p, q) => p[1].at - q[1].at)) if (x.at <= at && timers.has(i)) { if (x.every) x.at = at + x.every; else timers.delete(i); run(x.fn, ...x.a); }
    const list = frames; frames = new Map();
    for (const fn of list.values()) run(fn, at);
  }
  // 손의 움직임을 센서 값으로: 아래로 far(m)를 take초에 내려와 stop초에 멈춘다. 가만히 있을 때도 1초에 60번 값을 보낸다
  const G = 9.81, up = { x: 0, y: Math.sin(0.9) * G, z: Math.cos(0.9) * G }; let swing = null, stand = null;
  function feel(at) {
    if (typeof DeviceMotionEvent === 'undefined') return;
    const u = swing ? (at - swing.at) / 1000 : -1, { far = 0, take = 1, stop = 1 } = swing ?? {}, v = (2 * far) / (take + stop);
    const down = u > 0 && u < take ? (v / take) * (Math.PI / 2) * Math.sin((Math.PI * u) / take) : u >= take && u < take + stop ? (-v / stop) * (Math.PI / 2) * Math.sin((Math.PI * (u - take)) / stop) : 0;
    const own = Object.fromEntries(Object.entries(up).map(([k, x]) => [k, (-x / G) * down])), all = Object.fromEntries(Object.entries(up).map(([k, x]) => [k, x + own[k]]));
    const e = new DeviceMotionEvent('devicemotion', { acceleration: own, accelerationIncludingGravity: all, interval: 16 }); Object.defineProperty(e, 'timeStamp', { value: at }); dispatchEvent(e);
    if (stand) { const z = Math.min(1, Math.max(0, (at - stand.at) / stand.ms)); dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: stand.from + (stand.to - stand.from) * (z < 0.5 ? 2 * z * z : 1 - (2 - 2 * z) ** 2 / 2), gamma: 0 })); }
  }
  real.every(() => { if (live) pump(); }, 8);
  real.every(() => { if (live) feel(now()); }, 16);
  const seen = new WeakMap();
  function motion(fresh) {                                 // CSS 움직임도 같은 시계를 따르게 한다. fresh: 처음 보는 움직임은 지금 막 시작한 것으로 친다
    for (const a of document.getAnimations()) {
      if (a.playState === 'finished' && (!fresh || seen.has(a))) continue;
      if (!seen.has(a)) { seen.set(a, fresh ? t : t - (Number(a.currentTime) || 0)); a.pause(); }
      const at = t - seen.get(a), end = a.effect?.getComputedTiming().endTime ?? Infinity;
      if (at >= end) a.finish(); else a.currentTime = at;
    }
  }
  const ease = u => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);
  let dot;
  const film = window.__film = {
    live() { if (!live) { live = true; mark = real.now(); for (const a of document.getAnimations()) if (seen.has(a)) { seen.delete(a); a.play(); } } },
    hold() { if (live) { t = now(); live = false; motion(); } },
    // 화면 부품이 새로 그리기를 기다렸다가, 새로 생긴 움직임을 처음 자리에 붙잡아 둔다. 그러지 않으면 화면을 담는 동안 진짜 시간으로 흘러가 앞부분이 사라진다
    async settle() { for (let i = 0; i < 3; i++) await new Promise(ok => { const c = new MessageChannel(); c.port1.onmessage = ok; c.port2.postMessage(0); }); motion(true); },
    tick(ms) { const n = Math.max(1, Math.round(ms / 16.7)), from = t; for (let i = 1; i <= n; i++) { t = from + (ms * i) / n; feel(t); } pump(); motion(); },
    hand(far, take = 0.19, stop = 0.05) { swing = { at: now(), far, take, stop }; },
    stand(from, to, ms) { stand = { at: now(), from, to, ms }; },
    // 천천히 밀어 올리기
    scroll(to, ms, el) { const box = el ? document.querySelector(el) : document.scrollingElement, from = box.scrollTop, t0 = now(); const step = at => { const u = Math.min(1, (at - t0) / ms); box.scrollTop = from + (to - from) * ease(u); if (u < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); },
    // 대고 있는 손가락. on이 0이면 뗀다
    finger(x, y, on) {
      let d = document.getElementById('film-finger');
      if (!d) { d = document.createElement('div'); d.id = 'film-finger'; d.style.cssText = 'position:fixed;z-index:99999;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(14,14,16,.2);border:2px solid rgba(14,14,16,.38);pointer-events:none'; document.body.append(d); }
      if (on) { d.style.left = x + 'px'; d.style.top = y + 'px'; } d.style.display = on ? 'block' : 'none';
    },
    // 손가락이 닿는 자리를 보여 주는 동그라미
    touch(x, y) {
      if (!dot) { dot = document.createElement('div'); dot.style.cssText = 'position:fixed;z-index:99999;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(14,14,16,.2);border:2px solid rgba(14,14,16,.38);pointer-events:none;opacity:0'; document.documentElement.append(dot); }
      dot.style.left = x + 'px'; dot.style.top = y + 'px';
      const t0 = now(), step = at => { const s = at - t0; dot.style.opacity = s < 130 ? s / 130 : s < 330 ? 1 : Math.max(0, 1 - (s - 330) / 260); dot.style.transform = `scale(${s < 130 ? 1.35 - 0.35 * (s / 130) : s < 230 ? 1 - 0.14 * ((s - 130) / 100) : 0.86 + 0.5 * Math.min(1, (s - 230) / 360)})`; if (s < 640) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    },
  };
  // 지도 카메라: 사람이 두 손가락으로 옮기고 키우고 돌리는 것을 대신한다. 지도 객체는 화면 부품이 들고 있는 것을 찾아 쓴다.
  film.state = () => {
    const el = document.querySelector('.map'); let f = el[Object.keys(el).find(k => k.startsWith('__reactFiber$'))];
    for (; f; f = f.return) for (let h = f.memoizedState; h && typeof h === 'object' && 'next' in h; h = h.next) { const c = h.memoizedState?.current; if (c?.map?.easeTo) return c; }
    return null;
  };
  film.fly = (to, ms, even) => { const s = film.state(); s.homed = false; s.map.easeTo({ ...to, duration: ms, easing: even ? u => u : ease }); };
  film.car = () => film.state().pos;
  // 가게에서 동쪽으로 dx, 북쪽으로 dy 미터 떨어진 곳이 화면의 어디인가
  film.spot = (dx, dy) => { const { map, home } = film.state(), c = film.home ??= home ?? map.getCenter(), r = map.getContainer().getBoundingClientRect(), p = map.project([c.lng + dx / (111320 * Math.cos((c.lat * Math.PI) / 180)), c.lat + dy / 110540]); return [r.x + p.x, r.y + p.y]; };
  const native = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function (o) {
    if (live || !o || o.behavior !== 'smooth') return native.call(this, o);
    const r = this.getBoundingClientRect(), s = document.scrollingElement;
    film.scroll(Math.max(0, Math.min(s.scrollHeight - innerHeight, s.scrollTop + r.top - (o.block === 'center' ? (innerHeight - r.height) / 2 : 0))), 520);
  };
})();
