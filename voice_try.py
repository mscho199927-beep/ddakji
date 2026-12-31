# 시연 영상의 목소리 후보를 만든다. 같은 글을 여러 모델과 말투로 읽혀 wav 로 저장하고, 받아쓰기로 제대로 읽었는지 적는다.
#   python voice_try.py <묶음> <저장할 폴더>
import json, os, re, sys, time
import numpy as np, soundfile as sf
group, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
SAY = '에이아이한테 맛집 물어보면, 진짜 잘 알려 주잖아요. 근데 그 앞에 차 대도 되는지는요? 한마디도 안 해 줘요. 여기도 그래요. 문 앞에 잠깐만 세워도, 과태료가 팔만 원이에요. 그래서 만들었어요. 딱지 값.'
# 말투는 모두 지어낸 사람이다. 실제 사람의 목소리를 흉내 내지 않는다.
STYLE = {
    'f1': 'A Korean woman in her late twenties chatting with a close friend. Relaxed, unpolished everyday speech, uneven natural rhythm with small pauses and breaths, a hint of a smile. Not a narrator, not an announcer',
    'f2': 'A Korean woman in her early thirties, calm and warm, talking to a colleague at the next desk. Soft, low-key, natural everyday speech. Not a narrator',
    'm1': 'A Korean man in his early thirties chatting with a close friend. Relaxed, unpolished everyday speech, uneven natural rhythm with small pauses and breaths, low-mid voice. Not a narrator, not an announcer',
    'm2': 'A Korean man in his late twenties talking to the camera like a friendly vlogger. Lively but not exaggerated, natural everyday speech',
}
made = []
def keep(name, w, sr, took):
    w = np.asarray(w, dtype=np.float32).squeeze()
    sf.write(os.path.join(out, name + '.wav'), w, sr); made.append({'name': name, 'sec': round(len(w) / sr, 2), 'sr': sr, 'took': round(took, 1)}); print(made[-1], flush=True)

if group.startswith('vox'):
    import torch
    from voxcpm import VoxCPM
    torch.set_num_threads(os.cpu_count() or 4)
    model = VoxCPM.from_pretrained('openbmb/VoxCPM2', load_denoiser=False, optimize=False, device='cpu')
    for s in (['f1', 'f2'] if group == 'vox-f' else ['m1', 'm2']):
        for seed in (1, 2, 3):
            torch.manual_seed(seed); np.random.seed(seed); t = time.time()
            w = model.generate(text=f'({STYLE[s]}){SAY}', cfg_value=2.0, inference_timesteps=10)
            keep(f'vox-{s}-{seed}', w, model.tts_model.sample_rate, time.time() - t)
elif group.startswith('qwd'):
    import torch
    from qwen_tts import Qwen3TTSModel
    torch.set_num_threads(os.cpu_count() or 4)
    model = Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign', device_map='cpu', dtype=torch.float32)
    for s in (['f1', 'f2'] if group == 'qwd-f' else ['m1', 'm2']):
        for seed in (1, 2, 3):
            torch.manual_seed(seed); t = time.time()
            w, sr = model.generate_voice_design(text=SAY, language='Korean', instruct=STYLE[s] + '.')
            keep(f'qwd-{s}-{seed}', w[0], sr, time.time() - t)
elif group == 'super':
    from supertonic import TTS
    tts = TTS(auto_download=True)
    for v in ('F1', 'F2', 'F3', 'F4', 'F5', 'M1', 'M2', 'M3', 'M4', 'M5'):
        t = time.time()
        w, _ = tts.synthesize(SAY.replace('? 한마디도', '? <breath> 한마디도').replace('그래서', '<breath> 그래서'), voice_style=tts.get_voice_style(voice_name=v), lang='ko', total_steps=12, speed=1.0, silence_duration=0.22)
        keep(f'super-{v}', w, getattr(tts, 'sample_rate', 44100), time.time() - t)

# 받아쓰기로 견준다
from faster_whisper import WhisperModel
asr = WhisperModel('large-v3-turbo', device='cpu', compute_type='int8')
plain = lambda s: re.sub(r'[^0-9A-Za-z가-힣]', '', s)
def far(a, b):
    d = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        p, d[0] = d[0], i
        for j, y in enumerate(b, 1): p, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, p + (x != y))
    return d[-1]
for m in made:
    w, sr = sf.read(os.path.join(out, m['name'] + '.wav'), dtype='float32'); n = int(len(w) * 16000 / sr)
    w16 = np.interp(np.arange(n) * sr / 16000, np.arange(len(w)), w).astype(np.float32)
    seg, _ = asr.transcribe(w16, language='ko', beam_size=5, word_timestamps=True); seg = list(seg)
    m['heard'] = ' '.join(s.text.strip() for s in seg); m['off'] = far(plain(m['heard']), plain(SAY).replace('에이아이', 'AI').replace('팔만', '8만'))
    m['words'] = [[x.word.strip(), round(x.start, 2), round(x.end, 2)] for s in seg for x in (s.words or [])]
    print(m['name'], m['sec'], 'off', m['off'], m['heard'], flush=True)
json.dump(made, open(os.path.join(out, 'check.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
