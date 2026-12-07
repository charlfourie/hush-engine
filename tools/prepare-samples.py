"""
Prepare Hush Engine's sampled instruments from the Versilian Community Sample Library (VCSL, CC0).

  python3 tools/prepare-samples.py /path/to/VCSL

For each instrument it picks the notes listed below, trims the silence before the attack,
measures each note's tuning, cuts it to length with a fade, normalises the whole instrument
together (so the natural balance between notes is kept), finds a loop for sustained sounds,
and encodes small mono MP3s (every browser can decode MP3). It writes samples/<instrument>/
and samples/manifest.json.

Needs numpy, scipy and ffmpeg with libmp3lame.
"""
import json, os, re, subprocess, sys, tempfile
import numpy as np
import scipy.io.wavfile as wav

VCSL = sys.argv[1] if len(sys.argv) > 1 else '.'
OUT = os.path.join(os.path.dirname(__file__), '..', 'samples')
PC = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'B': 11}

# name, folder, file pattern (group 1 = note name like 'A#3'), octave offset (2 when the library's C3 is
# middle C, 1 when C4 is), keep notes in [lo, hi], seconds to keep, loop (seconds) for sustained sounds
INSTRUMENTS = [
    ('piano', 'Chordophones/Zithers/Grand Piano, Kawai/Sustains', r'GPiano_sus_([A-G]#?-?\d)_v2', 2, (33, 98), 8.0, None,
     'Kawai grand piano, soft velocity'),
    ('kalimba', 'Idiophones/Plucked Idiophones/Kalimba, Kenya', r'MainSpirit_([A-G]#?-?\d)_', 2, (40, 100), 3.2, None,
     'Kenyan kalimba (mbira)'),
    ('vibes', 'Idiophones/Struck Idiophones/Vibraphone/Soft Mallets', r'Vibes_soft_([A-G]#?-?\d)_v1', 2, (40, 100), 7.0, None,
     'Vibraphone, soft mallets'),
    ('bowedvibes', 'Idiophones/Struck Idiophones/Vibraphone/Bowed', r'Vibes_bowed_([A-G]#?-?\d)_', 2, (40, 100), 12.0, (3.0, 9.0),
     'Vibraphone, bowed'),
    ('harp', 'Chordophones/Composite Chordophones/Concert Harp', r'KSHarp_([A-G]#?-?\d)_mf1', 1, (36, 96), 6.0, None,
     'Concert harp, mezzo-forte'),
    ('glasses', 'Idiophones/Friction Idiophones/Wine Glasses/Sustains/Slow', r'glass\d_([A-G]#?-?\d)_', 2, (50, 100), 11.0, (3.0, 8.5),
     'Wine glasses, rubbed'),
    ('organ', "Aerophones/Edge-blown Aerophones/Renaissance Organ/8'", r'Room_([A-G]#?-?\d)_', 2, (33, 90), 8.0, (2.0, 6.5),
     'Renaissance organ, 8-foot stop'),
    ('chimes', 'Idiophones/Struck Idiophones/Hand Chimes', r'sus_([A-G]#?-?\d)_', 2, (40, 100), 7.0, None,
     'Hand chimes'),
]


def midi_of(name, octave_offset):
    m = re.match(r'([A-G]#?)(-?\d)', name)
    return (int(m.group(2)) + octave_offset) * 12 + PC[m.group(1)]


def read(path):
    sr, raw = wav.read(path)
    x = raw.astype(np.float64)
    if raw.dtype.kind in 'iu':
        x /= float(2 ** (8 * raw.dtype.itemsize - 1))
    if x.ndim > 1:
        x = x.mean(axis=1)
    return sr, x


def tuning_cents(x, sr, midi):
    """How far the note is from equal temperament, from the strongest of its first three harmonics."""
    f = 440 * 2 ** ((midi - 69) / 12)
    start = int(0.15 * sr)
    seg = x[start:start + int(0.6 * sr)]
    if len(seg) < 4096:
        return 0.0
    n = len(seg)
    spec = np.abs(np.fft.rfft(seg * np.hanning(n), 16 * n))
    fr = np.fft.rfftfreq(16 * n, 1 / sr)
    best, cents = 0, 0.0
    for k in (1, 2, 3):
        lo, hi = k * f * 2 ** (-0.7 / 12), k * f * 2 ** (0.7 / 12)
        band = (fr >= lo) & (fr <= hi)
        if not band.any():
            continue
        i = np.argmax(np.where(band, spec, 0))
        if spec[i] > best:
            best, cents = spec[i], 1200 * np.log2(fr[i] / (k * f))
    return float(cents) if abs(cents) < 60 else 0.0


def zero_cross_near(x, i, rising=True):
    for d in range(0, 4000):
        for j in (i + d, i - d):
            if 0 < j < len(x) - 1 and ((x[j - 1] < 0 <= x[j]) if rising else (x[j - 1] > 0 >= x[j])):
                return j
    return i


def main():
    os.makedirs(OUT, exist_ok=True)
    manifest = {'source': 'Versilian Community Sample Library (VCSL), CC0: https://github.com/sgossner/VCSL', 'instruments': {}}
    total = 0
    for name, folder, pattern, octave_offset, (lo, hi), keep, loop, label in INSTRUMENTS:
        d = os.path.join(VCSL, folder)
        picked = {}
        for f in sorted(os.listdir(d)):
            m = re.search(pattern, f)
            if not m or not f.lower().endswith('.wav'):
                continue
            midi = midi_of(m.group(1), octave_offset)
            if lo <= midi <= hi and midi not in picked:
                picked[midi] = os.path.join(d, f)
        notes = []
        for midi, path in sorted(picked.items()):
            sr, x = read(path)
            peak = np.abs(x).max()
            first = int(np.argmax(np.abs(x) > peak * 0.02))
            x = x[max(0, first - int(0.004 * sr)):]
            x = x[:int(keep * sr)]
            fade = int(min(0.6, keep * 0.15) * sr)
            if loop is None and len(x) > fade:
                x[-fade:] *= np.linspace(1, 0, fade) ** 2
            notes.append({'midi': midi, 'x': x, 'sr': sr, 'tune': round(tuning_cents(x, sr, midi), 1)})
        peak = max(np.abs(n['x']).max() for n in notes)
        os.makedirs(os.path.join(OUT, name), exist_ok=True)
        entries = []
        for n in notes:
            x = n['x'] / peak * 0.89  # about -1 dBFS for the loudest note of the instrument
            entry = {'note': n['midi'], 'file': f"{name}/{n['midi']}.mp3", 'tune': n['tune']}
            if loop:
                a, b = (zero_cross_near(x, int(t * n['sr'])) for t in loop)
                if b > len(x) - 10:
                    b = zero_cross_near(x, len(x) - int(0.3 * n['sr']))
                entry['loop'] = [round(a / n['sr'], 4), round(b / n['sr'], 4)]
            with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as tmp:
                wav.write(tmp.name, n['sr'], (x * 32767).astype(np.int16))
            out = os.path.join(OUT, entry['file'])
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp.name, '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-q:a', '7', out], check=True)
            os.unlink(tmp.name)
            total += os.path.getsize(out)
            entries.append(entry)
        manifest['instruments'][name] = {'label': label, 'notes': entries}
        print(f"{name:11s} {len(entries):2d} notes  {min(e['note'] for e in entries)}–{max(e['note'] for e in entries)}  "
              f"tune {min(e['tune'] for e in entries):+.0f}…{max(e['tune'] for e in entries):+.0f} cents")
    with open(os.path.join(OUT, 'manifest.json'), 'w') as f:
        json.dump(manifest, f, indent=1)
    print(f'total {total / 1e6:.1f} MB')


if __name__ == '__main__':
    main()
