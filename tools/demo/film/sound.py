# 시연 영상의 소리. 음성을 때에 맞춰 놓고, 배경음과 효과음은 여기서 직접 합성한다(남의 음원을 쓰지 않는다).
#   python sound.py <timeline.json, voice.json 이 든 폴더> <저장할 wav>
import json, os, subprocess, sys
import numpy as np, soundfile as sf, pyloudnorm as pyln
from scipy.ndimage import minimum_filter1d, uniform_filter1d
from scipy.signal import butter, fftconvolve, lfilter, resample_poly, sosfilt
build, dst = sys.argv[1:3]; SR = 48000; rng = np.random.default_rng(7)
T, V = [json.load(open(os.path.join(build, f), encoding='utf-8')) for f in ('timeline.json', 'voice.json')]; END = T['end']; N = int(END * SR)
def band(x, lo=None, hi=None, order=2):
    if lo and hi: s = butter(order, [lo, hi], 'band', fs=SR, output='sos')
    elif lo: s = butter(order, lo, 'high', fs=SR, output='sos')
    else: s = butter(order, hi, 'low', fs=SR, output='sos')
    return sosfilt(s, x, axis=0)
def peakeq(x, f, q, g):                                                                        # 한 음역만 조금 키우거나 줄인다
    A, w = 10 ** (g / 40), 2 * np.pi * f / SR; al = np.sin(w) / (2 * q); return lfilter([1 + al * A, -2 * np.cos(w), 1 - al * A], [1 + al / A, -2 * np.cos(w), 1 - al / A], x)
def put(bus, x, at, gain=1.0, pan=0.0):
    i = int(round(at * SR)); a, b = max(0, i), min(len(bus), i + len(x))
    if b <= a: return
    x = x[a - i:b - i]; l, r = np.cos((pan + 1) * np.pi / 4) * 2 ** 0.5, np.sin((pan + 1) * np.pi / 4) * 2 ** 0.5
    bus[a:b] += (x[:, None] * [l, r] if x.ndim == 1 else x) * gain
meter = pyln.Meter(SR); loud = lambda x: meter.integrated_loudness(x)
db = lambda v: 10 ** (v / 20)

# 1. 음성: 낮은 웅웅거림을 걷고, 묶음마다 크기를 맞춘다. 줄마다 따로 맞추지 않아야 말의 세고 여림이 남는다. 가까운 방에서 말한 듯한 아주 옅은 울림을 더한다
voice = np.zeros((N, 2)); takes = {}
for l in V['lines']: takes.setdefault(l['wav'], []).append(l)
for wav, ls in takes.items():
    x, sr = sf.read(wav, dtype='float64'); x = x if sr == SR else resample_poly(x, SR, sr); x = band(x, 70); x = peakeq(peakeq(x, 220, 1, -1.0), 3600, 1, 1.2); x *= db(-17 - loud(x)); x = np.tanh(x / 0.78) * 0.78
    for l in ls:
        p = x[int(l['a'] * SR):int(l['b'] * SR)].copy(); f = int(0.012 * SR); p[:f] *= np.linspace(0, 1, f); p[-f:] *= np.linspace(1, 0, f); put(voice, p, l['at'])
rt = np.arange(int(0.22 * SR)) / SR; near = np.stack([band(rng.standard_normal(len(rt)), 300, 5000) * np.exp(-rt / 0.045) for _ in range(2)], 1); near /= np.sqrt((near ** 2).sum(0))
air = band(rng.standard_normal((N, 2)), None, 900, 1); air *= db(-64) / np.sqrt((air ** 2).mean())                # 말 사이가 뚝 끊겨 들리지 않게 깔아 두는 방 소리
voice_dry = voice.copy(); voice = voice + np.stack([fftconvolve(voice[:, c], near[:, c])[:N] for c in (0, 1)], 1) * 0.07 + air

# 2. 배경음: 전자 피아노, 퉁기는 소리, 낮은 음, 가벼운 북. 이름이 나오는 순간(drop)에 북이 들어온다
drop, close = T['drop'], T['scenes']['outro']['start']; bars = round((close - drop) / 2.35); BAR = (close - drop) / bars; E = BAR / 8; intro = round((drop - T['scenes']['fact']['start']) / BAR)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def keys(m, sec, vel):
    t = np.arange(int(sec * SR)) / SR; f = hz(m); tau = 1.5 * (60 / m); env = np.minimum(1, t / 0.005) * np.exp(-t / tau)
    x = np.sin(2 * np.pi * f * t + (0.95 * vel * np.exp(-t / 0.35) + 0.12) * np.sin(2 * np.pi * f * t)) + 0.09 * vel * np.exp(-t / 0.05) * np.sin(2 * np.pi * f * 7 * t)
    r = int(0.06 * SR); x[-r:] *= np.linspace(1, 0, r); return x * env * vel
def pluck(m, vel):
    t = np.arange(int(0.5 * SR)) / SR; f = hz(m); return vel * np.minimum(1, t / 0.002) * (np.sin(2 * np.pi * f * t) * np.exp(-t / 0.16) + 0.28 * np.sin(2 * np.pi * f * 3.93 * t) * np.exp(-t / 0.035))
def bass(m, sec, vel):
    t = np.arange(int(sec * SR)) / SR; f = hz(m); x = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t) + 0.12 * np.sin(6 * np.pi * f * t); r = int(0.05 * SR); x[-r:] *= np.linspace(1, 0, r); return vel * np.minimum(1, t / 0.008) * np.exp(-t / 0.9) * x
def kick(vel):
    t = np.arange(int(0.3 * SR)) / SR; return vel * np.sin(2 * np.pi * (46 * t + 74 * 0.032 * (1 - np.exp(-t / 0.032)))) * np.exp(-t / 0.11) * np.minimum(1, t / 0.001)
def noise(sec, tau, lo, hi, vel):
    t = np.arange(int(sec * SR)) / SR; return vel * band(rng.standard_normal(len(t)), lo, hi) * np.exp(-t / tau) * np.minimum(1, t / 0.001)
CH = [(31, [59, 62, 66, 69]), (33, [61, 64, 66, 71]), (30, [57, 61, 64, 68]), (35, [57, 62, 66, 73])]             # G장7(9) - A6 - F#단7 - B단7
kb, pl, lowb, dr = [np.zeros((N, 2)) for _ in range(4)]
def chord(at, notes, sec, vel, roll=0.0):
    for i, m in enumerate(notes): put(kb, keys(m, sec, vel), at + i * roll, 0.2, -0.28 + 0.19 * i)
for b in range(-intro, bars):
    at = drop + b * BAR; root, notes = CH[b % 4]; main = b >= 0; last = b == -1
    chord(at, notes, BAR * (1.1 if not main else 0.42), 0.8 if main else 0.62, 0 if main else 0.022)
    if main: chord(at + 3 * E, notes, BAR * 0.36, 0.5); chord(at + 6 * E, notes[1:], BAR * 0.24, 0.42)
    order = [0, 2, 1, 3, 2, 1, 3, 2]
    if b >= -intro + 1:
        for i in range(8 if not last else 6):
            if main and i % 2 == 0 and b % 8 < 4: continue                                   # 앞 네 마디는 성기게
            put(pl, pluck(notes[order[i]] + 12, 0.55 + 0.25 * (i % 4 == 0)), at + i * E + rng.normal(0, 0.003), 0.16 * (0.7 if main else 1), 0.42 if i % 2 else -0.42)
    if main:
        put(lowb, bass(root + 12, 2.6 * E, 0.9), at, 0.24); put(lowb, bass(root + 12, 1.1 * E, 0.6), at + 3 * E, 0.24); put(lowb, bass(root + 12 + (7 if b % 2 else 12), 1.5 * E, 0.55), at + 6 * E, 0.2)
        for i, v in ((0, 1), (4, 0.85), (7, 0.35)): put(dr, kick(v), at + i * E, 0.42)
        for i in (2, 6): put(dr, noise(0.16, 0.045, 1100, 4200, 1), at + i * E, 0.085, 0.05); put(dr, noise(0.05, 0.012, 1500, 6000, 1), at + i * E - 0.012, 0.05, 0.05)
        for i in range(8): put(dr, noise(0.07, 0.018 if i % 2 == 0 else 0.03, 6500, 15000, 1), at + i * E + (0.012 if i % 2 else 0), 0.03 if i % 2 else 0.018, 0.25)
t0 = close                                                                                    # 끝: 두 화음을 지나 으뜸화음으로 앉는다
chord(t0, CH[0][1], BAR * 0.6, 0.75); put(lowb, bass(43, BAR * 0.5, 0.8), t0, 0.24); chord(t0 + BAR / 2, CH[1][1], BAR * 0.6, 0.7); put(lowb, bass(45, BAR * 0.5, 0.7), t0 + BAR / 2, 0.24)
chord(t0 + BAR, [57, 61, 64, 66, 74], 4.2, 0.85, 0.03); put(lowb, bass(38, 3.2, 0.9), t0 + BAR, 0.26); put(dr, kick(0.7), t0 + BAR, 0.4)
for i, m in enumerate([78, 81, 85, 90]): put(pl, pluck(m, 0.6 - 0.08 * i), t0 + BAR + 0.18 + i * E, 0.14, -0.3 + 0.2 * i)
tt = np.arange(N) / SR; kb *= np.stack([1 + 0.12 * np.sin(2 * np.pi * 4.1 * tt), 1 - 0.12 * np.sin(2 * np.pi * 4.1 * tt)], 1)
it = np.arange(int(1.6 * SR)) / SR; ir = np.stack([band(rng.standard_normal(len(it)), 250, 5200) * np.exp(-it / 0.38) for _ in range(2)], 1); ir /= np.sqrt((ir ** 2).sum(0))
wet = kb * 0.5 + pl * 0.8 + dr * 0.08; room = np.stack([fftconvolve(wet[:, c], ir[:, c])[:N] for c in (0, 1)], 1)
music = band(kb, 90, 6500, 1) + pl + lowb + dr + room * 0.34
gate = np.ones(N); g = int((drop - 1.6 * E) * SR); h = int((drop - 0.02) * SR); gate[g:h] = np.linspace(1, 0.12, h - g) ** 1.5                 # 이름이 나오기 직전에 숨을 죽인다
rise = np.clip((tt - (drop - intro * BAR)) / 1.2, 0, 1); music *= (gate * rise * np.clip((END - tt) / 1.4, 0, 1))[:, None]
music *= db(-25.5 - loud(music))
env = uniform_filter1d(np.abs(voice_dry).max(1), int(0.05 * SR)) > 0.012; duck = np.zeros(N); v = 0.0; up, down = 1 - np.exp(-1 / (0.07 * SR / 64)), 1 - np.exp(-1 / (0.38 * SR / 64))
for i in range(0, N, 64): k = float(env[i:i + 64].any()); v += (k - v) * (up if k > v else down); duck[i:i + 64] = v
music *= db(-6.5 * uniform_filter1d(duck, 512))[:, None]                    # 말하는 동안 6.5dB 낮춘다

# 3. 효과음
fx = np.zeros((N, 2)); slap = T['slap']
R0 = slap - 1.7; t = np.arange(int((R0 + 0.4) * SR)) / SR; speed = np.clip(1 - t / R0, 0, 1) ** 1.6; put(fx, band(rng.standard_normal(len(t)), 90, 620) * speed * np.minimum(1, t / 0.15), 0.2, 0.09, -0.25)                       # 차가 들어와 선다
def thump(f0, f1, tau, vel): t = np.arange(int(0.5 * SR)) / SR; return vel * np.sin(2 * np.pi * (f1 * t + (f0 - f1) * 0.03 * (1 - np.exp(-t / 0.03)))) * np.exp(-t / tau)
put(fx, thump(210, 58, 0.1, 1), slap, 0.5); put(fx, noise(0.12, 0.016, 900, 7000, 1), slap - 0.004, 0.42); put(fx, noise(0.3, 0.06, 250, 1600, 1), slap, 0.12)                                       # 딱지가 붙는다
for x in T['taps']: put(fx, noise(0.03, 0.004, 1400, 5200, 1), x, 0.055); put(fx, thump(420, 260, 0.014, 1), x, 0.035)                                                                                   # 손가락이 닿는다
for a, b in T['runs']:                                                                      # 지도 위에서 차가 달리는 소리. 떠날 때 커지고 설 때 잦아든다
    t = np.arange(int(max(0.3, b - a) * SR)) / SR; u = t / t[-1]; put(fx, band(rng.standard_normal(len(t)), 100, 560) * np.minimum(1, u / 0.2) * np.minimum(1, (1 - u) / 0.35), a, 0.055, 0.25)
for h in T['slaps']:                                                                        # 휴대폰을 내려친다: 바람을 가르고 '탁'. 넘어간 딱지는 종이가 스치는 소리를 내다 바닥에 닿는다
    x, k = h['at'] - 0.03, 1.0 if h['big'] else 0.5; t = np.arange(int(0.2 * SR)) / SR; put(fx, band(rng.standard_normal(len(t)), 420, 2600) * (t / 0.2) ** 2.2, x - 0.2, 0.11 * k, 0.3)
    put(fx, noise(0.1, 0.011, 1000, 8500, 1), x - 0.002, 0.46 * k, 0.15); put(fx, thump(240, 66, 0.085, 1), x, 0.44 * k, 0.1); put(fx, noise(0.26, 0.05, 260, 1800, 1), x, 0.13 * k, 0.1)
    if h['big']: t = np.arange(int(0.5 * SR)) / SR; put(fx, band(rng.standard_normal(len(t)), 1800, 8200) * np.sin(np.pi * t / 0.5) ** 2 * (1 + 0.6 * np.sin(2 * np.pi * 17 * t)), x + 0.07, 0.045, 0.2); put(fx, thump(220, 96, 0.035, 1), x + 0.6, 0.17); put(fx, noise(0.05, 0.009, 800, 5200, 1), x + 0.6, 0.1)
for a, b, r in T.get('pulls', []):                                                           # 딱지를 당겨 뜯는다: 점선이 한 마디씩 끊기다 '북'
    for i in range(9): put(fx, noise(0.03, 0.005, 2200, 9000, 1), a + (b - a) * ((i + 1) / 9) ** 0.8, 0.05 + 0.008 * i, 0.1)
    u = np.arange(int(0.36 * SR)) / SR; put(fx, band(rng.standard_normal(len(u)), 1300, 9000) * (u / 0.36) ** 0.35 * (1 - u / 0.36) ** 0.9 * (0.3 + 0.7 * (np.sin(2 * np.pi * 44 * u) > -0.2)), r, 0.26, 0.12); put(fx, band(rng.standard_normal(len(u)), 900, 5200) * np.sin(np.pi * u / 0.36) ** 2, r + 0.3, 0.05, 0.4)
for x in T.get('flips', []):                                                                # 딱지가 넘어간다: 종이가 스치다 '탁' 하고 눕는다
    u = np.arange(int(0.5 * SR)) / SR; put(fx, band(rng.standard_normal(len(u)), 1800, 8200) * np.sin(np.pi * u / 0.5) ** 2 * (1 + 0.6 * np.sin(2 * np.pi * 17 * u)), x + 0.02, 0.05, 0.2); put(fx, thump(230, 72, 0.07, 1), x + 0.5, 0.3, 0.1); put(fx, noise(0.1, 0.012, 1000, 8000, 1), x + 0.5, 0.2, 0.1)
t = np.arange(int(0.6 * SR)) / SR; put(fx, band(rng.standard_normal(len(t)), 350, 2200) * np.sin(np.pi * t / 0.6) ** 2, T['swap'] - 0.22, 0.05, 0.3)                                                       # 보낸 휴대폰이 나가고 받은 휴대폰이 들어온다
n = len(T['bill_ticks'])
for i, x in enumerate(T['bill_ticks']): put(fx, noise(0.022, 0.0035, 1700, 6500, 1), x, 0.05 + 0.03 * i / n, -0.5 + (i * 0.37) % 1.0); put(fx, thump(210, 105, 0.02, 1), x, 0.045)                      # 딱지가 잇달아 붙는다
put(fx, thump(150, 54, 0.15, 1), T['bill']['full'], 0.36); put(fx, noise(0.1, 0.014, 900, 6500, 1), T['bill']['full'], 0.16)                                                                              # 1억
for x in T['lots']: put(fx, thump(320, 480, 0.05, 1), x, 0.07); put(fx, thump(480, 640, 0.06, 1), x + 0.09, 0.06)      # 주차장에 닿는 소리
for x in T['stick']: put(fx, thump(190, 80, 0.05, 1), x, 0.16); put(fx, noise(0.06, 0.01, 1000, 6000, 1), x, 0.1)                                                                                       # 지도 위의 딱지
put(fx, thump(120, 52, 0.16, 1), T['fact']['zero'], 0.34)                                                                                                                                             # 0번
t = np.arange(int(0.9 * SR)) / SR; put(fx, band(rng.standard_normal(len(t)), 2500, 11000) * (t / 0.9) ** 3, drop - 0.92, 0.05); put(fx, noise(1.6, 0.35, 3500, 13000, 1), drop, 0.03)                 # 이름이 나올 때
for z in T['view'][1:]: t = np.arange(int(0.7 * SR)) / SR; put(fx, band(rng.standard_normal(len(t)), 300, 1500) * np.sin(np.pi * t / 0.7) ** 2, z['at'] + 0.03, 0.016)                                           # 화면이 커지고 작아진다
put(fx, thump(150, 70, 0.045, 1), T['door'], 0.17); put(fx, noise(0.07, 0.012, 400, 2600, 1), T['door'], 0.07)                                                                                          # 차 문

mix = band(voice + music + fx, 28, None, 2); mix *= db(-14.6 - loud(mix))
peak = np.abs(mix).max(1); need = np.minimum(1, 0.84 / np.maximum(peak, 1e-6)); w = int(0.004 * SR)                 # 앞을 조금 내다보는 리미터
mix *= uniform_filter1d(minimum_filter1d(need, 2 * w + 1), 2 * w + 1)[:, None]
sf.write(dst, mix.astype(np.float32), SR, subtype='PCM_24')
print('마디', bars, '한 마디 %.3f초(%.1f BPM), 앞 %d마디' % (BAR, 240 / BAR, intro)); print('전체 %.1f LUFS, 최고 %.2f, 음성 %.1f, 배경음 %.1f, 효과음 최고 %.2f' % (loud(mix), np.abs(mix).max(), loud(voice), loud(music), np.abs(fx).max()))
if len(sys.argv) > 3: sf.write(sys.argv[3], (music * 2).astype(np.float32), SR)
