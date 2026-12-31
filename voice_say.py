# 고른 목소리(voice-g.wav, 지어낸 사람)로 대사를 한 묶음씩 이어 읽힌다. 받아쓰기로 틀린 곳을 세고, 소리의 자연스러움 점수를 함께 적는다.
#   python voice_say.py <묶음: a|b|c|d> <방식: u1|u2|u3|c1> <저장할 폴더>
#   u: 목소리와 말투를 그대로 이어받아 읽는다. c: 목소리만 빌리고 말투를 글로 시킨다. 뒤의 수는 씨앗
import json, os, re, sys, time
import numpy as np, soundfile as sf, torch
from voxcpm import VoxCPM
take, how, out = sys.argv[1:4]; os.makedirs(out, exist_ok=True)
S = json.load(open('say.json', encoding='utf-8')); text = ' '.join(l['say'] for l in S['lines'] if l['take'] == take); seed = int(how[1:])
STYLE = 'A Korean man in his early thirties chatting with a close friend. Relaxed, unpolished everyday speech, uneven natural rhythm with small pauses and breaths. Not a narrator'
torch.set_num_threads(os.cpu_count() or 4); torch.manual_seed(seed); np.random.seed(seed)
model = VoxCPM.from_pretrained('openbmb/VoxCPM2', load_denoiser=False, optimize=False, device='cpu'); t = time.time()
if how[0] == 'u': w = model.generate(text=text, prompt_wav_path='voice-g.wav', prompt_text=S['ref'], reference_wav_path='voice-g.wav', cfg_value=2.0, inference_timesteps=10)
else: w = model.generate(text=f'({STYLE}){text}', reference_wav_path='voice-g.wav', cfg_value=2.0, inference_timesteps=10)
w = np.asarray(w, dtype=np.float32).squeeze(); sr = model.tts_model.sample_rate; name = f'{take}-{how}'
sf.write(f'{out}/{name}.wav', w, sr); print(name, round(len(w) / sr, 2), '초, 만드는 데', round(time.time() - t), '초', flush=True); del model

from faster_whisper import WhisperModel
asr = WhisperModel('large-v3-turbo', device='cpu', compute_type='int8')
plain = lambda s: re.sub(r'[^0-9A-Za-z가-힣]', '', s)
def far(a, b):
    d = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        p, d[0] = d[0], i
        for j, y in enumerate(b, 1): p, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, p + (x != y))
    return d[-1]
n = int(len(w) * 16000 / sr); w16 = np.interp(np.arange(n) * sr / 16000, np.arange(len(w)), w).astype(np.float32)
seg = list(asr.transcribe(w16, language='ko', beam_size=5, word_timestamps=True)[0]); heard = ' '.join(s.text.strip() for s in seg)
want = plain(' '.join(' '.join(l['sub']) for l in S['lines'] if l['take'] == take)); r = dict(name=name, sec=round(len(w) / sr, 2), heard=heard, off=min(far(plain(heard), want), far(plain(heard), plain(text))), words=[[x.word.strip(), round(x.start, 2), round(x.end, 2)] for s in seg for x in (s.words or [])])
try:
    mos = torch.hub.load('tarepan/SpeechMOS:v1.2.0', 'utmos22_strong', trust_repo=True); r['mos'] = round(float(mos(torch.from_numpy(w16)[None], 16000)), 3)
except Exception as e: print('자연스러움 점수를 못 냈다', str(e)[:200])
print(r['name'], 'off', r['off'], 'mos', r.get('mos'), heard, flush=True)
json.dump(r, open(f'{out}/{name}.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
