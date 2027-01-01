// 딱지치기: 휴대폰을 아래로 휙 내렸다가 딱 멈추는 움직임을 알아본다.
//   쥔 방향과 기종에 상관없이 '땅 쪽'으로 잰 빠르기만 본다. 아이폰은 가속도와 중력의 부호가 둘 다 안드로이드와 거꾸로라, 둘을 곱해 재면 같은 값이 나온다.
//   땅 쪽은 '중력을 더한 가속도 - 가속도'로 안다. 두 값이 한 박자 어긋나 들어와도 속지 않게, 0.15초쯤 고르게 이어 잡고 크기가 중력과 많이 다르면 버린다.
//   걷거나 흔들 때는 위로 튀는 일이 잇달아 생기므로, 바로 앞이 잠잠했을 때만 친 것으로 본다. 떨어뜨린 휴대폰은 세지 않는다.
export const SLAP = {
  swing: 1.1,                    // 내려오는 빠르기가 이만큼은 되어야 한다 (m/s)
  back: 9, within: 130,          // 가장 빠른 뒤 0.13초 안에 이만큼 세게 멈춰야 한다 (m/s², ms)
  calm: 1300, calmMax: 12,       // 앞의 1.3초 동안 위로 이만큼 튄 적이 없어야 한다 (ms, m/s²)
  rest: 900,                     // 한 번 치면 0.9초 쉰다 (ms)
  fall: 3, fallMs: 200,          // 무게가 거의 사라진 채 0.2초가 넘으면(20cm) 떨어지는 중이다. 힘을 빼고 툭 떨구듯 치는 손은 이보다 짧다 (m/s², ms)
};

// 비싼 딱지일수록 무겁다. 넘기는 데 드는 빠르기: 4만 원 1.1m/s, 8만 원 1.4m/s, 12만 원 1.7m/s
export const weightOf = (won: number) => (won >= 12 ? 1.7 : won >= 8 ? 1.4 : SLAP.swing);

// 내려치는 동안 지도가 따라 흔들리지 않게, 이 시각까지는 기울기를 따라가지 않는다 (performance.now)
export const still = { until: 0 };

export type Vec = { x: number; y: number; z: number };

// 센서가 올 때마다 feed(시각ms, 가속도, 중력을 더한 가속도)를 부른다. 친 순간이면 그 빠르기(m/s)를, 아니면 0을 돌려준다.
export function makeSlap(c = SLAP) {
  let v = 0, peak = 0, peakAt = -1e9, last = 0, dead = -1e9, fallAt = 0, to: Vec | null = null;
  const bumps: number[] = [];                                                          // 최근에 위로 크게 튄 때
  const feed = (t: number, a: Vec, g: Vec) => {
    const dt = Math.min(0.05, Math.max(0.001, (t - last) / 1000)); last = t;
    const x = g.x - a.x, y = g.y - a.y, z = g.z - a.z, n = Math.hypot(x, y, z) || 1;
    if (!to) to = { x, y, z };
    else if (Math.abs(n - 9.81) < 4) { const k = 1 - Math.exp(-dt / 0.15); to.x += (x - to.x) * k; to.y += (y - to.y) * k; to.z += (z - to.z) * k; }
    const down = -(a.x * to.x + a.y * to.y + a.z * to.z) / (Math.hypot(to.x, to.y, to.z) || 1);      // 땅 쪽으로 붙은 가속도
    if (Math.hypot(g.x, g.y, g.z) < c.fall) { fallAt ||= t; if (t - fallAt > c.fallMs) dead = Math.max(dead, t + 700); } else fallAt = 0;
    while (bumps.length && t - bumps[0]! > c.calm) bumps.shift();
    v = Math.max(0, v * Math.exp(-dt / 0.5) + (Math.abs(down) > 0.6 ? down * dt : 0));
    if (v >= peak || t - peakAt > c.within) { peak = v; peakAt = t; }
    if (-down >= c.back && peak >= c.swing && t - peakAt <= c.within && t > dead) {
      const calm = !bumps.some(b => b < peakAt - 90), power = peak;
      bumps.push(t);
      if (calm) { dead = t + c.rest; v = peak = 0; return power; }
    } else if (-down >= c.calmMax) bumps.push(t);
    return 0;
  };
  return { feed, speed: () => v };
}
