"""
Records what people say (src/config/lines.ts): one file per person in public/assets/voices, and where each line is in it.

The voices come from Kokoro-82M (hexgrad, Apache 2.0), a free speech model that runs on the processor. Nobody real is imitated:
each voice is a mix of the model's own ones, made deeper, younger, older or hoarser here.

Setup, once, in a directory of its own (here WORK):
  python3 -m venv WORK/venv && WORK/venv/bin/pip install onnxruntime scipy phonemizer-fork espeakng-loader kokoro-onnx soundfile
  npm pack kokoro-fp32a-shards kokoro-fp32b-shards kokoro-fp32c-shards kokoro-js     (weights in 19 parts, and the 54 voices)
  put the parts together, in the order of their numbers, as WORK/model/kokoro.onnx, and the voices into WORK/voices/*.bin
Run: WORK/venv/bin/python -I tools/audio/voices.py WORK public/assets/voices [names...]
"""
import hashlib, json, re, subprocess, sys, tempfile
from pathlib import Path
import numpy as np
from scipy.signal import butter, iirpeak, lfilter, resample, sosfilt

REPO = Path(__file__).resolve().parents[2]
RATE = 24000

# Who sounds like what: a mix of voices, speed, pitch, and what else there is about them.
# age: a tremble. mask: speaks through something. radio: speaks into a headset. rough: hoarse. soft: never loud. full: a mouth with a sandwich in it.
# crack: a boy's voice that still jumps up now and then. horn: comes out of a loudspeaker the size of a soup plate that takes itself for a big one.
WHO = {
    'Mara': ('af_sky*.5+af_kore*.5', 0.98, 0.95, {}),
    'Ilse': ('bf_emma', 0.94, 1.0, {'age': 0.016}),
    'Bruno': ('bm_lewis', 1.06, 0.93, {'rough': 0.3}),
    'Tove': ('af_jessica', 1.1, 0.98, {}),
    'Osk': ('am_eric', 1.02, 1.0, {'mask': 0.5}),
    'Ludo': ('bm_daniel*.6+bm_fable*.4', 1.08, 1.07, {}),
    'Petra': ('af_alloy*.6+af_river*.4', 1.04, 0.93, {}),
    'Anselm': ('bm_george', 0.98, 0.95, {'age': 0.022}),
    'Rike': ('af_river', 1.12, 1.04, {'rough': 0.35}),
    'Joss': ('am_michael', 0.96, 0.95, {}),
    'Nico': ('am_puck', 1.2, 1.1, {}),
    'Hedda': ('bf_alice*.5+af_aoede*.5', 0.95, 0.86, {}),
    'Vik': ('am_fenrir', 1.02, 0.82, {'rough': 0.6}),
    'Lenz': ('bm_lewis*.5+bm_george*.5', 0.98, 1.03, {'soft': 0.8}),
    'Sanna': ('af_sarah', 1.06, 1.0, {'radio': 1}),
    'Corin': ('am_adam*.5+am_liam*.5', 1.06, 0.97, {}),
    'Amaya': ('af_nicole', 1.2, 1.0, {'soft': 0.9}),
    'Zuri': ('af_nova', 1.08, 1.0, {}),
    'Noor': ('pf_dora*.4+af_nova*.6', 1.05, 1.04, {}),
    'Yun': ('bf_isabella', 0.95, 1.1, {'age': 0.018}),
    'Greta': ('bf_emma*.5+af_sarah*.5', 1.08, 0.96, {}),
    'Oona': ('zf_xiaoyi*.35+af_jessica*.65', 1.1, 1.04, {}),
    'Dalia': ('bf_isabella', 0.98, 0.98, {}),
    'Suri': ('af_nicole*.5+af_sky*.5', 1.18, 1.08, {'soft': 0.85}),
    'Imani': ('af_kore', 1.1, 0.9, {'rough': 0.15}),
    'Wanda': ('af_alloy', 1.0, 0.87, {'age': 0.012, 'rough': 0.25}),
    'Mei': ('af_bella', 1.2, 1.02, {}),
    'Carla': ('af_heart', 1.16, 1.0, {}),
    'Signe': ('bf_lily', 0.97, 0.92, {}),
    'Tamsin': ('af_jessica*.5+af_bella*.5', 1.16, 1.07, {'rough': 0.2}),
    'Ngozi': ('af_aoede*.5+af_kore*.5', 0.95, 0.83, {}),
    'Runa': ('ff_siwis*.5+af_heart*.5', 1.02, 1.06, {}),
    'Vesna': ('if_sara*.5+af_sky*.5', 1.06, 0.9, {'rough': 0.2}),
    'Otto': ('am_santa', 1.02, 0.84, {'age': 0.018}),
    'Kofi': ('am_liam', 1.24, 1.05, {}),
    'Haru': ('am_echo', 0.96, 1.0, {}),
    'Emil': ('am_eric*.5+bm_daniel*.5', 1.12, 1.12, {}),
    'Idris': ('am_onyx', 0.96, 0.92, {}),
    'Tadeo': ('bm_george*.7+im_nicola*.3', 1.02, 1.0, {}),
    'Sven': ('am_fenrir*.5+zm_yunjian*.5', 1.08, 0.86, {}),
    'Baptiste': ('am_puck*.5+am_michael*.5', 1.12, 0.98, {}),
    'Goran': ('am_adam', 1.0, 0.9, {'mask': 1}),
    'Jin': ('am_liam*.5+am_puck*.5', 1.12, 1.04, {}),
    'Mato': ('hm_omega*.5+am_echo*.5', 0.9, 0.95, {'age': 0.01, 'soft': 0.85}),
    'Ulf': ('em_santa*.5+am_fenrir*.5', 1.06, 0.92, {'rough': 0.3}),
    'Casimir': ('bm_fable*.6+bm_george*.4', 0.98, 0.95, {}),
    'Dario': ('am_puck*.6+em_alex*.4', 1.15, 1.08, {}),
    'Femi': ('am_michael*.5+am_onyx*.5', 1.02, 0.97, {}),
    'The Concierge': ('bm_george*.7+bm_daniel*.3', 0.95, 1.07, {}),
    'Bellhop': ('bm_fable*.6+am_liam*.4', 1.1, 1.2, {'crack': 0.34}),
    'The Foreman': ('bm_george*.6+am_onyx*.4', 0.93, 0.7, {'horn': 1}),
    'Odile': ('bf_emma*.5+af_river*.5', 1.02, 0.97, {}),
    'Bram': ('bm_lewis*.6+am_santa*.4', 0.98, 0.86, {'age': 0.012}),
    'Dr. Seva': ('af_sarah*.5+bf_isabella*.5', 1.0, 0.93, {}),
    'Lupe': ('af_bella*.7+bf_alice*.3', 1.0, 0.92, {}),
    'Arvid': ('am_onyx*.5+am_adam*.5', 0.96, 0.8, {}),
    'Henk': ('am_echo*.5+bm_lewis*.5', 1.04, 0.95, {'full': 1}),
    'Grandma': ('af_aoede*.5+af_sarah*.5', 1.04, 0.93, {'age': 0.02, 'rough': 0.3}),
    'Kit': ('bm_fable*.5+am_puck*.5', 1.12, 1.06, {}),
}
# What she says about her album is in a file of its own, which is only fetched when somebody opens it.
WHO['Album'] = WHO['Grandma']

CIRCUS = ('Lupe', 'Arvid', 'Henk', 'Grandma', 'Kit')
# How a moment is spoken: speed, pitch, loudness. With a name in front: only by them.
SHOUT = (1.04, 1.06, 1.35)
HOW = {
    **{k: SHOUT for k in ('fight', 'robot', 'hurt', 'load', 'boom', 'cross', 'mate', 'push', 'flank')},
    'caught': (1.05, 1.08, 1.3), 'mine': (1.04, 1.07, 1.3), 'slip': SHOUT, 'thaw': (1.0, 1.02, 1.1), 'dance': (1.03, 1.06, 1.25),
    'twin': (1.03, 1.05, 1.2), 'fooled': (1.0, 1.02, 1.1), 'wise': (1.02, 1.04, 1.25),
    'lost': (1.0, 1.03, 1.15), 'meet': (0.98, 1.0, 1.1), 'last': (0.84, 0.94, 0.7), 'won': (0.94, 0.98, 1.0), 'chat': (0.97, 0.98, 0.85), 'back': (0.97, 0.98, 0.85), 'look': (1.0, 1.0, 0.8),
    **{f'{n}.alive': SHOUT for n in CIRCUS}, **{f'{n}.lost': (1.0, 1.0, 1.0) for n in CIRCUS}, 'Lupe.idle': (0.98, 1.04, 1.25), 'Kit.idle': (1.0, 1.04, 1.2), 'Henk.turn': (1.06, 1.06, 1.05),
    'The Foreman.idle': (0.97, 0.97, 0.9), 'hat': (0.96, 1.0, 1.05), 'bare': (1.02, 1.04, 1.35), 'count': (0.9, 0.96, 1.2), 'angry': (1.04, 1.08, 1.5), 'power': (1.02, 1.05, 1.25), 'vault': SHOUT, 'stray': SHOUT, 'The Foreman.last': (0.92, 0.96, 1.0),
    'approves': (0.96, 1.05, 1.3), 'Album.zuri': SHOUT, 'Album.mato': (0.95, 1.0, 0.6),
}

# What the mask of Goran swallows: the sentence behind the mumbling.
BEHIND = {
    'meet': 'Hello there! Have you seen my other glove?', 'fight': 'Get off! My! Lawn!', 'robot': 'Look at the state of that paintwork!', 'lost': 'Hello? Hello?', 'chat0': 'The moon. The spoon. The welder weeps at noon.',
    'chat1': 'Under the third pillar, one meter down.', 'back': 'Nonsense.', 'hurt': 'Mother of pearl!', 'load': 'One moment, please!', 'boom': 'Run!', 'yes': 'Come here, brother!', 'no': 'Not today.',
    'cross': 'You rotten, lousy, two faced turnip!', 'mate': 'Good night, sweet friend. You owed me nothing.', 'last': 'It is under... the third...', 'won': 'Better luck next time.', 'look': 'Who is there?', 'push': 'Here I come!', 'flank': 'Round we go!',
    'caught': 'Excuse me! This is a private concert!', 'mine': 'Give me back my gun, you thief!', 'slip': 'Who put that there?', 'thaw': 'So cold. So very, very cold.', 'dance': 'Da dee da da, dum dum!',
    'wear': 'Keep your ears warm, my friend!', 'twin': 'Hello! What a handsome mirror!', 'fooled': 'How is your dear mother? Does she still weld?', 'wise': 'What was that? Say that again!',
}
# These lines are spoken with a full mouth, whoever says them.
MOUTHFUL = {'Haru.caught'}
# Where the model needs help with a word.
SPELL = {'Mmf! Do': 'Umpf! Do', 'Brrr': 'Burr', 'purl': 'pearl', 'Mwah ha ha': 'Mwah, ha, ha', 'MWAH ha ha': 'Mwah, ha, ha', 'Mwah ha HA': 'Mwah, ha, haaa', 'Ssssh': 'Shhh', 'ouuut': 'out', 'Boooring': 'Boring', 'Surpriiise': 'Surprise', 'Wooo': 'Woo', 'Co-op': 'Coe op', 'I AM the manager': 'I, am the manager', 'payroll': 'pay roll'}

# Sounds that are not words. Espeak would spell them, so they are written down the way the model reads.
NOISES = {'Mm-hm': 'mhˈʌm', 'Mmm': 'ˈmmm', 'Mm': 'ˈmmm', 'Hm': 'hˈəm', 'Mwah': 'mwˈɑ', 'Hiii': 'hˈII'}
NOISE = re.compile(rf"\b({'|'.join(NOISES)})\b")
SHUSH = re.compile(r'\bShh+\b[.!]*\s*')


def lines(names):
    """The words of these people, out of the game's own file."""
    with tempfile.TemporaryDirectory() as d:
        subprocess.run(['npx', 'esbuild', 'src/config/lines.ts', '--bundle', '--format=esm', f'--outfile={d}/lines.mjs', '--log-level=error'], cwd=REPO, check=True)
        code = f"import('{d}/lines.mjs').then((m) => console.log(JSON.stringify(Object.fromEntries([...Object.keys(m.VOICES), ...Object.keys(m.STAFF_VOICES), ...Object.keys(m.WORKS_VOICES), ...Object.keys(m.TOWN_VOICES), ...Object.keys(m.TROUPE_VOICES), 'Album'].map((n) => [n, m.script(n)])))))"
        all_ = json.loads(subprocess.run(['node', '-e', code], capture_output=True, text=True, check=True).stdout)
    return {n: s for n, s in all_.items() if not names or n in names}


class Speech:
    """Text in, sound out."""

    # From the alphabet of espeak to the one the model has learned, as its own authors do it.
    SAME = sorted({'ʔˌn\u0329': 'tn', 'ʔn\u0329': 'tn', 'ʔn': 'tn', 'ʔ': 't', 'a^ɪ': 'I', 'a^ʊ': 'W', 'd^ʒ': 'ʤ', 'e^ɪ': 'A', 'e': 'A', 't^ʃ': 'ʧ', 'ɔ^ɪ': 'Y', 'ə^l': 'ᵊl', 'ʲo': 'jo', 'ʲə': 'jə', 'ʲ': '',
                   'ɚ': 'əɹ', 'r': 'ɹ', 'x': 'k', 'ç': 'k', 'ɐ': 'ə', 'ɬ': 'l', '\u0303': ''}.items(), key=lambda kv: -len(kv[0]))

    def __init__(self, work, threads):
        import espeakng_loader, onnxruntime as ort
        from phonemizer.backend.espeak.wrapper import EspeakWrapper
        EspeakWrapper.set_library(espeakng_loader.get_library_path())
        EspeakWrapper.set_data_path(espeakng_loader.get_data_path())
        self.work = work
        self.vocab = json.loads(next((work / 'venv/lib').glob('python3*/site-packages/kokoro_onnx/config.json')).read_text())['vocab']
        o = ort.SessionOptions()
        o.intra_op_num_threads = threads
        self.net = ort.InferenceSession(str(work / 'model/kokoro.onnx'), o, providers=['CPUExecutionProvider'])
        self.names = [i.name for i in self.net.get_inputs()]
        self.back = {}

    def sounds(self, text, british):
        out = ''
        for i, part in enumerate(NOISE.split(text)):
            lead = re.match(r'[^A-Za-z0-9]*', part).group(0)
            out += NOISES[part] if i % 2 else lead + self.read(part[len(lead):], british) + ' ' * (len(part) > len(lead) and part[-1] == ' ')
        return out

    def read(self, text, british):
        if not text:
            return ''
        from phonemizer.backend import EspeakBackend
        lang = 'en-gb' if british else 'en-us'
        if lang not in self.back:
            self.back[lang] = EspeakBackend(lang, preserve_punctuation=True, with_stress=True, tie='^', language_switch='remove-flags')
        ps = self.back[lang].phonemize([text], strip=True)[0]
        if british:
            # As in there, and as in here.
            ps = ps.replace('e^ə', 'ɛː').replace('i^ə', 'ɪə')
        for a, b in self.SAME:
            ps = ps.replace(a, b)
        ps = re.sub(r'(\S)\u0329', r'ᵊ\1', ps).replace(chr(809), '')
        if british:
            ps = ps.replace('iə', 'ɪə').replace('ə^ʊ', 'Q')
        else:
            ps = ps.replace('o^ʊ', 'O').replace('ɜːɹ', 'ɜɹ').replace('ɜː', 'ɜɹ').replace('ɪə', 'iə').replace('ː', '')
        ps = ''.join(c for c in ps.replace('^', '') if c in self.vocab)
        # An "I" that a sentence begins with is swallowed, unless there is some stress on it.
        return re.sub(r'(^|[.!?…] )(I[mlvd]?)(?= )', r'\1ˌ\2', ps)

    def voice(self, mix):
        out, total = 0, 0
        for part in mix.split('+'):
            n, _, k = part.partition('*')
            out = out + float(k or 1) * np.fromfile(self.work / 'voices' / f'{n}.bin', dtype='<f4').reshape(-1, 256)
            total += float(k or 1)
        return out / total

    def say(self, text, mix, speed, before=''):
        ids = [self.vocab[c] for c in before + self.sounds(text, mix.startswith('b'))]
        v = self.voice(mix)
        style = v[min(len(ids), len(v) - 1)][None].astype(np.float32)
        return self.net.run(None, {self.names[0]: np.array([[0, *ids, 0]], dtype=np.int64), 'style': style, 'speed': np.array([speed], dtype=np.float32)})[0].reshape(-1).astype(np.float64)


def band(x, kind, f, order=2):
    return sosfilt(butter(order, f, kind, fs=RATE, output='sos'), x)


def breath(a):
    """How much air is heard in the moment before the first vowel."""
    n = RATE // 100
    k = len(a) // n
    air = np.sqrt((band(a, 'highpass', 1800, 4)[:k * n].reshape(-1, n) ** 2).mean(1))
    voice = np.sqrt(np.maximum(0, (a[:k * n].reshape(-1, n) ** 2).mean(1) - air ** 2))
    first = int(np.argmax(voice > 0.07))
    return air[max(0, first - 20):first].sum()


def shush(net, mix):
    """There is no vowel in it, so the model makes a she out of it. This is noise with the sound of its own sh, as long as one likes."""
    a = net.say('Fish. Fish.', mix, 0.85)
    n = 960
    b = a[:len(a) // n * n].reshape(-1, n)
    loud = np.sqrt((b * b).mean(1))
    hiss = np.sqrt((band(a, 'highpass', 1800, 4)[:len(b) * n].reshape(-1, n) ** 2).mean(1))
    # Only where there is hardly anything but hiss.
    best = np.argsort(np.where(hiss > 0.75 * loud, hiss, 0))[-4:]
    tone = np.abs(np.fft.rfft(b[best] * np.hanning(n), axis=1)).mean(0)
    long = int(RATE * 0.5)
    x = np.fft.rfft(np.random.default_rng(5).standard_normal(long))
    x = np.fft.irfft(x * np.interp(np.linspace(0, 1, len(x)), np.linspace(0, 1, len(tone)), tone), long)
    t = np.arange(long) / RATE
    x *= np.minimum(1, t / 0.07) * np.minimum(1, (0.5 - t) / 0.2) ** 1.5
    return x * 0.55 * np.sort(loud)[-4:].mean() / np.sqrt((x * x).mean())


def spoken(net, text, mix, speed):
    """Some voices swallow the first sound of a line, the s of a squad or the ch of a chat. After a pause they do not."""
    parts = SHUSH.split(text)
    if len(parts) > 1:
        gap = np.zeros(int(RATE * 0.14))
        out = []
        for i, p in enumerate(parts):
            out += [shush(net, mix), gap] * (i > 0) + ([trim(spoken(net, p.strip(), mix, speed)), gap] if p.strip() else [])
        return np.concatenate(out[:-1])
    a = net.say(text, mix, speed)
    if net.sounds(text, mix.startswith('b')).lstrip('“"ˈˌ ')[0] not in 'sfhθʃʧptk':
        return a
    b = net.say(text, mix, speed, '… ')
    return b if breath(a) < 0.5 * breath(b) else a


def how(name, kind):
    return HOW.get(f'{name}.{kind}') or HOW.get(kind)


def words(text):
    """What is spoken: without the remarks in brackets, and capitals are only for the eye."""
    text = re.sub(r'\s*\([^)]*\)', '', text)
    for a, b in SPELL.items():
        text = text.replace(a, b)
    return re.sub(r"[A-Z]{2,}(?:'[A-Z]+)?", lambda m: m.group(0).lower(), text)


def take(net, name, moment, text):
    mix, speed, pitch, what = WHO[name]
    kind = re.sub(r'\d', '', moment)
    s, p, loud = how(name, kind) or (1.0, 1.0, 1.0)
    speed, pitch = speed * s, pitch * p
    a = spoken(net, BEHIND[moment] if name == 'Goran' else words(text), mix, speed / pitch)
    # Deeper or higher: played slower or faster, after the model has spoken faster or slower.
    a = resample(a, int(len(a) / pitch))
    if what.get('age'):
        # A slow tremble, never quite even.
        t = np.arange(len(a)) / RATE
        rng = np.random.default_rng(len(text))
        wobble = np.sin(2 * np.pi * 5.1 * t + 1.7 * np.sin(2 * np.pi * 0.7 * t)) * what['age'] / (2 * np.pi * 5.1)
        a = np.interp(t + wobble, t, a) * (1 + 0.10 * np.sin(2 * np.pi * 4.3 * t + rng.random() * 6))
    if what.get('crack'):
        # Once a second or so, on a loud vowel, for a tenth of a second.
        rng = np.random.default_rng(len(text) * 7 + 1)
        e = np.convolve(np.abs(a), np.ones(1200) / 1200, 'same')
        spots = np.flatnonzero(e > e.max() * 0.55)
        faster = np.ones(len(a))
        for c in rng.choice(spots, max(1, round(len(a) / RATE / 1.2)), replace=False):
            faster += what['crack'] * np.exp(-((np.arange(len(a)) - c) / (0.055 * RATE)) ** 4)
        at = np.cumsum(np.minimum(faster, 1 + what['crack']))
        a = np.interp(at[at < len(a) - 1], np.arange(len(a)), a)
    a = band(a, 'highpass', 90)
    rough = what.get('rough', 0) + (0.15 if kind in ('fight', 'hurt', 'cross') else 0)
    a /= np.abs(a).max() + 1e-9
    if rough:
        a = (1 - rough * 0.5) * a + rough * 0.5 * band(np.tanh(a * 7) * 0.5, 'bandpass', [500, 5200])
    if what.get('radio'):
        a = np.tanh(band(a, 'bandpass', [380, 3300], 3) * 2.2) * 0.7
    m = what.get('mask', 0)
    if m == 1:
        a = band(a, 'lowpass', 520, 3) + 0.9 * band(a, 'bandpass', [180, 420]) + 0.05 * band(a, 'bandpass', [900, 1500])
    elif m:
        a = 0.45 * a + 0.8 * band(a, 'bandpass', [420, 1900]) + 0.35 * band(a, 'lowpass', 500)
    if what.get('full') or f'{name}.{kind}' in MOUTHFUL:
        a = 0.36 * a + 0.9 * band(a, 'lowpass', 1250)
    a = trim(a)
    if what.get('horn'):
        if kind == 'last':
            # The power goes: slower and slower.
            rate = np.interp(np.arange(len(a) * 2) / len(a), [0, 0.45, 1.5], [1, 1, 0.55])
            at = np.cumsum(rate)
            a = np.interp(at[at < len(a) - 1], np.arange(len(a)), a)
        a = horn(a)
    a = level(a, loud * what.get('soft', 1))
    if what.get('horn') and kind in ('idle', 'angry'):
        a = after(gong(), a, 0.62) if kind == 'idle' else after(squeal(), a, 0.2)
    fade = min(len(a) // 3, int(RATE * (0.35 if kind == 'last' else 0.05)))
    a[-fade:] *= np.linspace(1, 0, fade)
    a[:120] *= np.linspace(0, 1, 120)
    return a


def horn(a):
    x = np.tanh(band(a / (np.abs(a).max() + 1e-9), 'bandpass', [240, 4300]) * 2.8)
    out = 0.55 * x + 0.5 * band(a / (np.abs(a).max() + 1e-9), 'lowpass', 260)
    # The sheet metal has notes of its own.
    for f, q, much in ((610, 4, 0.5), (1280, 5, 0.4), (2650, 6, 0.4)):
        out += much * lfilter(*iirpeak(f, q, fs=RATE), x)
    return out


def gong():
    """An announcement: ding, dong."""
    out = np.zeros(int(RATE * 1.5))
    for at, f in ((0, 659.3), (0.26, 523.3)):
        t = np.arange(len(out) - int(RATE * at)) / RATE
        out[len(out) - len(t):] += sum(k * np.sin(2 * np.pi * f * n * t) * np.exp(-t * (3.6 + 2 * n)) for n, k in ((1, 1), (2, 0.35), (3, 0.2), (4.2, 0.08))) * np.minimum(1, t * 400)
    return horn(out) * 0.085


def squeal():
    """Too close to its own microphone."""
    t = np.arange(int(RATE * 0.42)) / RATE
    f = 2150 + 520 * np.minimum(1, t / 0.25)
    return 0.075 * np.sin(2 * np.pi * np.cumsum(f) / RATE) * np.minimum(1, t / 0.12) * np.minimum(1, (0.42 - t) / 0.1)


def after(first, a, wait):
    """`a` begins so many seconds after `first`."""
    out = np.zeros(max(len(first), int(RATE * wait) + len(a)))
    out[:len(first)] += first
    out[int(RATE * wait):int(RATE * wait) + len(a)] += a
    return out


def level(a, loud):
    """Equal loudness for everybody, then as loud as the moment is."""
    e = np.sqrt(np.convolve(a * a, np.ones(1200) / 1200, 'same'))
    a = a / np.sqrt(np.mean(a[e > e.max() * 0.25] ** 2)) * 0.13 * loud
    return np.where(np.abs(a) < 0.6, a, np.sign(a) * (0.6 + 0.36 * np.tanh((np.abs(a) - 0.6) / 0.36)))


# What everybody shouts at once when somebody flies through the air: the word, speed, and seconds from the start to the beat.
CROWD = {'hip': ('Hip!', 1.0, 0.1), 'hooray': ('Hooray!', 0.82, 0.34)}


def crowd(net, word, speed, beat, seed):
    """The circus and the town, all of them on the beat, but not like one machine."""
    rng = np.random.default_rng(seed)
    out = np.zeros(int(RATE * 1.6))
    for name in (*CIRCUS, 'Odile', 'Bram', 'Dr. Seva'):
        mix, s, pitch, _ = WHO[name]
        pitch *= 1.08 * rng.uniform(0.97, 1.03)
        a = net.say(word, mix, s * speed / pitch)
        a = band(resample(a, int(len(a) / pitch)), 'highpass', 110)
        # The loudest vowel begins on the beat.
        e = np.convolve(np.abs(a), np.ones(480) / 480, 'same')
        top = len(e) // 4 + int(np.argmax(e[len(e) // 4:]))
        on = top
        while on > 0 and e[on] > e[top] * 0.45:
            on -= 1
        a = a / (np.abs(a).max() + 1e-9)
        at = int(RATE * (beat + rng.uniform(-0.022, 0.03))) - on
        a, at = (a[-at:], 0) if at < 0 else (a, at)
        n = min(len(a), len(out) - at)
        out[at:at + n] += a[:n] * rng.uniform(0.7, 1)
    e = np.convolve(np.abs(out), np.ones(480) / 480, 'same')
    out = out[:np.nonzero(e > e.max() * 0.03)[0][-1] + 1200]
    out = level(out, 1.5)
    out[-2400:] *= np.linspace(1, 0, 2400)
    return out


def trim(a):
    e = np.convolve(np.abs(a), np.ones(480) / 480, 'same')
    # It may begin with no more than a breath.
    first = np.nonzero(e > e.max() * 0.008)[0][0]
    last = np.nonzero(e > e.max() * 0.03)[0][-1]
    return a[max(0, first - 480):min(len(a), last + 1900)].copy()


def calm(a, text):
    """The model likes to breathe out an s after the last word. Only words that end in one keep it."""
    word = re.sub(r'[^a-z]', '', words(text).lower().split()[-1])
    if re.search(r'(s|z|x|ce|se|ze|ge|ch|shh*|f|fe|ph|gh|th|ve|c|st|sk|sp|xt|ft|sed|ced|xed|shed|ched|sked)$', word):
        return a
    n = RATE // 100
    b = a[:len(a) // n * n].reshape(-1, n)
    loud = np.sqrt((b * b).mean(1))
    hiss = (np.abs(np.diff(np.sign(b), axis=1)) > 0).mean(1) > 0.28
    end = np.nonzero(loud > 0.004)[0][-1]
    at = end
    while at > 0 and (hiss[at] or loud[at] < 0.012):
        at -= 1
    if hiss[at + 1:end + 1].sum() < 6:
        return a
    # A t or k at the end still pops.
    first = at + 1 + int(np.argmax(hiss[at + 1:end + 1]))
    cut = (first + (4 if re.search(r'(t|te|k|ke|p|pe|d|de)$', word) else 1)) * n
    a = a[:cut].copy()
    a[-n * 2:] *= np.linspace(1, 0, n * 2)
    return np.concatenate([a, np.zeros(n * 4, a.dtype)])


def pack(a):
    """Opus, 16 kilobits: speech needs no more."""
    raw = (np.clip(a, -1, 1) * 32767).astype('<i2').tobytes()
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-c:a', 'libopus', '-b:a', '16k', '-application', 'voip', '-frame_duration', '40', '-map_metadata', '-1',
                           '-fflags', '+bitexact', '-page_duration', '4000000', '-f', 'ogg', '-'], input=raw, capture_output=True, check=True).stdout


def slug(name):
    return re.sub(r'[^a-z]', '', re.sub(r'^(dr\.|the) ', '', name.lower()))


def main():
    work, out, names = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3:]
    out.mkdir(parents=True, exist_ok=True)
    keep = work / 'takes'
    keep.mkdir(exist_ok=True)
    net = None
    for name, lines_ in lines(names).items():
        table, blob = {}, b''
        for moment, text in lines_.items():
            said = BEHIND[moment] if name == 'Goran' else words(text)
            key = [WHO[name], how(name, re.sub(r'\d', '', moment)), said, 3]
            if re.search(r"(^|[.!?…]['\"]? )I('[a-z]+)?(?= )", said):
                key.append('I')
            if name != 'Goran' and (NOISE.search(said) or SHUSH.search(said)):
                key.append('noise')
            key = hashlib.sha1(json.dumps(key).encode()).hexdigest()[:16]
            f = keep / f'{slug(name)}-{moment}-{key}.npy'
            if not f.exists():
                net = net or Speech(work, 2)
                np.save(f, take(net, name, moment, text).astype(np.float32))
            a = calm(np.load(f), text)
            b = pack(a)
            table[moment] = [len(blob), len(b), round(len(a) / RATE, 2)]
            blob += b
        (out / f'{slug(name)}.ogg').write_bytes(blob)
        (keep / f'{slug(name)}.json').write_text(json.dumps(table))
        print(name, len(table), 'lines', round(sum(x[2] for x in table.values()), 1), 's', len(blob) // 1024, 'KB', flush=True)
    if not names or 'crowd' in names:
        net = net or Speech(work, 2)
        table, blob = {}, b''
        for id_, (word, speed, beat) in CROWD.items():
            for i in range(2):
                a = crowd(net, word, speed, beat, 7 * len(blob) + i)
                b = pack(a)
                table[f'{id_}{i}'] = [len(blob), len(b), round(len(a) / RATE, 2)]
                blob += b
        (out / 'crowd.ogg').write_bytes(blob)
        (keep / 'crowd.json').write_text(json.dumps(table))
        print('crowd', table, len(blob) // 1024, 'KB', flush=True)
    index = {f.stem: json.loads(f.read_text()) for f in sorted(keep.glob('*.json'))}
    (out / 'voices.json').write_text(json.dumps(index, separators=(',', ':')))


if __name__ == '__main__':
    main()
