'use client';
// 딱지를 칠 때의 '탁' 소리와 떨림. 소리 파일 없이 그 자리에서 만든다: 짧은 잡음 하나와 낮은 울림 하나. 비싼 딱지일수록 낮고 길다.
// 브라우저는 화면을 한 번이라도 누른 뒤에만 소리와 떨림을 낸다. 그 전에는 조용히 넘어간다.
let ctx: AudioContext | null = null;

export function knock(power: number, won: number) {
  if (!navigator.userActivation?.hasBeenActive) return;
  navigator.vibrate?.(Math.round(8 + 6 * Math.min(3, power)));
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') ctx.resume().catch(() => undefined);
    const t = ctx.currentTime + 0.005, loud = Math.min(0.6, 0.18 + 0.14 * power), heavy = Math.min(1, won / 12), long = 0.07 + 0.06 * heavy;
    const noise = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.03), ctx.sampleRate), data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
    const slap = new AudioBufferSourceNode(ctx, { buffer: noise }), band = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 2200 - 700 * heavy, Q: 0.8 }), high = new GainNode(ctx, { gain: loud });
    slap.connect(band).connect(high).connect(ctx.destination); slap.start(t);
    const hum = new OscillatorNode(ctx, { frequency: 190 - 60 * heavy }), low = new GainNode(ctx, { gain: 0 });
    hum.frequency.exponentialRampToValueAtTime(70, t + long);
    low.gain.setValueAtTime(loud * 0.9, t); low.gain.exponentialRampToValueAtTime(0.001, t + long);
    hum.connect(low).connect(ctx.destination); hum.start(t); hum.stop(t + long);
  } catch { /* 소리를 못 내는 브라우저에서는 딱지만 넘어간다 */ }
}

// 점선이 한 마디씩 끊기는 떨림. 아이폰은 떨림을 내어 주지 않아 조용히 넘어간다
export const tick = () => { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(5); };
// 딱지를 뜯는 '북' 소리: 점선의 마디처럼 잘게 끊기는 잡음 0.2초. 밤에 여는 화면이라 작게 낸다
export function rip() {
  if (!navigator.userActivation?.hasBeenActive) return;
  navigator.vibrate?.(14);
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') ctx.resume().catch(() => undefined);
    const noise = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.2), ctx.sampleRate), data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) { const at = i / data.length; data[i] = (Math.random() * 2 - 1) * (0.35 + 0.65 * (Math.sin(at * 90) > 0.2 ? 1 : 0)) * Math.sin(Math.PI * at ** 0.6); }
    const paper = new AudioBufferSourceNode(ctx, { buffer: noise }), band = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 3400, Q: 0.7 }), gain = new GainNode(ctx, { gain: 0.16 });
    paper.connect(band).connect(gain).connect(ctx.destination); paper.start();
  } catch { /* 소리를 못 내는 브라우저에서는 딱지만 뜯긴다 */ }
}
