# 시연 영상의 음성을 만든다. script.json 의 say 를 한 줄씩 읽어 wav 로 저장하고, 받아쓰기로 제대로 읽었는지 점검표를 남긴다.
#   python voice.py <엔진: qwen|super> <씨앗 번호> <저장할 폴더>
# qwen: Qwen3-TTS 1.7B CustomVoice(Apache-2.0)의 한국어 음색 Sohee / super: Supertonic 3(Open RAIL-M)의 여성 음색
import json, os, re, sys, time
import numpy as np, soundfile as sf
engine, seed, out = sys.argv[1], int(sys.argv[2]), sys.argv[3]
os.makedirs(out, exist_ok=True)
lines = json.load(open(os.path.join(os.path.dirname(__file__), 'script.json'), encoding='utf-8'))['lines']

def trim(w, sr):                      # 앞뒤의 조용한 자리를 떼고 60ms씩만 남긴다
    w = np.asarray(w, dtype=np.float32).squeeze(); n = int(sr * 0.02)
    e = np.array([np.sqrt(np.mean(w[i:i + n] ** 2)) for i in range(0, len(w) - n, n)]); on = np.where(e > max(e.max() * 0.02, 1e-4))[0]
    if not len(on): return w
    pad = int(sr * 0.06); return w[max(0, on[0] * n - pad): min(len(w), (on[-1] + 1) * n + pad)]

if engine == 'qwen':
    import torch
    from qwen_tts import Qwen3TTSModel
    torch.set_num_threads(os.cpu_count() or 4)
    model = Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice', device_map='cpu', dtype=torch.float32)
    print('음색', model.get_supported_speakers())
    def speak(text):
        torch.manual_seed(seed)
        w, sr = model.generate_custom_voice(text=text, language='Korean', speaker='Sohee', instruct='새로 만든 서비스를 친구에게 소개하듯, 밝고 담백한 목소리로 또박또박 말한다. 과장하지 않는다.')
        return w[0], sr
else:
    from supertonic import TTS
    tts = TTS(auto_download=True); style = tts.get_voice_style(voice_name=['F1', 'F2', 'F3', 'F4', 'F5'][seed % 5])
    def speak(text):
        w, _ = tts.synthesize(text, voice_style=style, lang='ko')
        return w, getattr(tts, 'sample_rate', 44100)

rows = []
for l in lines:
    t = time.time(); w, sr = speak(l['say']); w = trim(w, sr)
    sf.write(os.path.join(out, l['id'] + '.wav'), w, sr)
    rows.append({'id': l['id'], 'sec': round(len(w) / sr, 2), 'peak': round(float(np.abs(w).max()), 3), 'took': round(time.time() - t, 1)}); print(rows[-1], flush=True)

# 받아쓰기: 읽은 말이 대사와 같은지 글자 단위로 견준다
from faster_whisper import WhisperModel
asr = WhisperModel('large-v3-turbo', device='cpu', compute_type='int8')
plain = lambda s: re.sub(r'[^0-9A-Za-z가-힣]', '', s)
def far(a, b):
    d = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        p, d[0] = d[0], i
        for j, y in enumerate(b, 1): p, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, p + (x != y))
    return d[-1]
for l, r in zip(lines, rows):
    w, sr = sf.read(os.path.join(out, l['id'] + '.wav'), dtype='float32'); n = int(len(w) * 16000 / sr)
    w16 = np.interp(np.arange(n) * sr / 16000, np.arange(len(w)), w).astype(np.float32)       # 받아쓰기 모델은 16kHz를 듣는다
    seg, _ = asr.transcribe(w16, language='ko', beam_size=5, word_timestamps=True)
    seg = list(seg); heard = ' '.join(s.text.strip() for s in seg)
    r['heard'] = heard; r['words'] = [[w.word.strip(), round(w.start, 2), round(w.end, 2)] for s in seg for w in (s.words or [])]
    r['off'] = min(far(plain(heard), plain(l['say'])), far(plain(heard), plain(''.join(l['sub']))))
    print(r['id'], r['sec'], 'off', r['off'], heard, flush=True)
json.dump(rows, open(os.path.join(out, 'check.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
