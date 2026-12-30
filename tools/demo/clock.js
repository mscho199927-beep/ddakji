// 녹화용 시계. 화면의 시간을 멈춰 두고 한 프레임씩 넘긴다. 그래야 느린 컴퓨터에서 찍어도 움직임이 끊기지 않는다.
// __film.live() 는 진짜 시간대로 흐르게(불러오는 동안), __film.hold() 는 멈춤, __film.tick(ms) 는 그만큼 넘김.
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
  real.every(() => { if (live) pump(); }, 8);
  const seen = new WeakMap();
  function motion() {                                      // CSS 움직임도 같은 시계를 따르게 한다
    for (const a of document.getAnimations()) {
      if (a.playState === 'finished') continue;
      if (!seen.has(a)) { seen.set(a, t - (Number(a.currentTime) || 0)); a.pause(); }
      const at = t - seen.get(a), end = a.effect?.getComputedTiming().endTime ?? Infinity;
      if (at >= end) a.finish(); else a.currentTime = at;
    }
  }
  const ease = u => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);
  let dot;
  const film = window.__film = {
    live() { if (!live) { live = true; mark = real.now(); for (const a of document.getAnimations()) if (seen.has(a)) { seen.delete(a); a.play(); } } },
    hold() { if (live) { t = now(); live = false; motion(); } },
    tick(ms) { t += ms; pump(); motion(); },
    // 천천히 밀어 올리기
    scroll(to, ms, el) { const box = el ? document.querySelector(el) : document.scrollingElement, from = box.scrollTop, t0 = now(); const step = at => { const u = Math.min(1, (at - t0) / ms); box.scrollTop = from + (to - from) * ease(u); if (u < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); },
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
