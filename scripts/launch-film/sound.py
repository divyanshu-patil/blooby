"""A film's sound: music at 120 to the minute, and an effect at every moment the film names. Nothing is sampled.
   sound.py cues.json out.wav
   The film's score is a letter for each bar of two seconds: c calm · g groove · s still · b build, into the drop ·
   f full · h full with half the drums · o out: the second of these is the last chord, which rings to the end"""
import json, sys, wave
import numpy as np

film = json.load(open(sys.argv[1])); SCORE = film['score']
SR, END = 48000, film['end'] + .5
N = int(SR * END)
rng = np.random.default_rng(4)
T = lambda s: np.arange(int(SR * s)) / SR
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
bus = {k: np.zeros((N, 2)) for k in ('dry', 'wet', 'duck')}   # duck: what makes room for the kick


def put(where, x, at, gain=1.0, pan=0.0, send=0.0):
    i = int(round(at * SR))
    if i < 0: x, i = x[-i:], 0
    x = x[: max(0, N - i)]
    if not len(x): return
    if x.ndim == 1: x = np.stack([x * np.cos((pan + 1) * np.pi / 4), x * np.sin((pan + 1) * np.pi / 4)], 1) * 1.2
    bus[where][i:i + len(x)] += x * gain
    if send: bus['wet'][i:i + len(x)] += x * gain * send


def band(x, lo=0, hi=1e9, soft=0.35):
    """keeps what is between two pitches, with soft shoulders"""
    n = len(x); F = np.fft.rfft(x, axis=0); f = np.maximum(np.fft.rfftfreq(n, 1 / SR), 1)
    g = 1 / (1 + (lo / f) ** (2 / soft)) if lo else 1
    g = g / (1 + (f / hi) ** (2 / soft)) if hi < 1e8 else g
    return np.fft.irfft((F.T * g).T, n, axis=0)


def sweep(s, f0, f1, width=0.5, shape=None):
    """noise through a band that moves: wind"""
    n = int(SR * s); out = np.zeros(n); size = 2048; hop = 512; win = np.hanning(size); x = rng.standard_normal(n + size)
    f = np.maximum(np.fft.rfftfreq(size, 1 / SR), 1)
    for i in range(0, n - size, hop):
        c = f0 * (f1 / f0) ** (i / n)
        out[i:i + size] += np.fft.irfft(np.fft.rfft(x[i:i + size] * win) * np.exp(-(np.log(f / c) / width) ** 2)) * win
    t = np.linspace(0, 1, n)
    return out * (shape(t) if shape else np.sin(np.pi * t) ** 2) / 4


def tone(f, s, decay=6.0, parts=((1, 1),), attack=0.002, bend=None):
    t = T(s); f = np.full(len(t), float(f)) if bend is None else f * bend(t); ph = 2 * np.pi * np.cumsum(f) / SR
    x = sum(a * np.sin(ph * k) * np.exp(-t * decay * (0.6 + 0.4 * k)) for k, a in parts)
    return x * np.minimum(1, t / attack) * np.minimum(1, (s - t) / 0.01)


# --- the instruments ------------------------------------------------------------------------
def pluck(m, s=0.9): return tone(hz(m), s, 5.5, ((1, 1), (2, .28), (3.98, .32), (9.1, .07)), .0015) * .5       # a wooden bar, struck
def bell(m, s=1.6): return tone(hz(m), s, 2.6, ((1, 1), (2.76, .3), (5.4, .13)), .002) * .4
def bass(m, s):
    t = T(s); w = 2 * np.pi * hz(m) * t; x = np.sin(w) + .42 * np.sin(2 * w) * np.exp(-t * 7) + .2 * np.sin(3 * w) * np.exp(-t * 11)
    return np.tanh(x * 1.5) * np.minimum(1, t / .004) * np.minimum(1, (s - t) / .03) * .62
def pad(notes, s, bright=6, a=.35, r=.6):
    t = T(s); L = np.zeros(len(t)); R = np.zeros(len(t))
    for m in notes:
        for d, side in ((-.07, 0), (.06, 1), (.015, 0), (-.02, 1)):
            f = hz(m + d); ph = rng.random() * 6.28
            for k in range(1, 15):
                if f * k > 9000: break
                w = np.exp(-(k - 1) / bright) / k * np.sin(2 * np.pi * f * k * t + ph * k)
                if side: R += w
                else: L += w
    return np.stack([L, R], 1) * (np.minimum(1, t / a) * np.minimum(1, (s - t) / r))[:, None] / len(notes) * .42
def stab(notes, s=.34, bright=9): return pad(notes, s, bright, .004, .16) * np.exp(-T(s) * 5)[:, None] * 1.9
def kick(): t = T(.42); return np.tanh(np.sin(2 * np.pi * (48 * t + 26 * (1 - np.exp(-t * 34)) * .16 * 6.2)) * np.exp(-t * 8.5) * 1.9) * .92 + band(rng.standard_normal(len(t)), 2500) * np.exp(-t * 400) * .1
def clap(): t = T(.3); return band(rng.standard_normal(len(t)), 900, 6500) * (sum(np.exp(-np.maximum(0, t - d) * 180) * (t >= d) for d in (0, .011, .021)) * .5 + np.exp(-t * 17) * .55) * .5
def snap(): t = T(.16); return (band(rng.standard_normal(len(t)), 1600, 5200) * np.exp(-t * 55) * .7 + np.sin(2 * np.pi * 1850 * t) * np.exp(-t * 90) * .22)
def hat(open_=False): t = T(.24 if open_ else .06); return band(rng.standard_normal(len(t)), 7500) * np.exp(-t * (16 if open_ else 75)) * .33
def shake(): t = T(.09); return band(rng.standard_normal(len(t)), 5200, 11000) * np.sin(np.pi * t / .09) ** 2 * .2
def tom(m): return tone(hz(m), .4, 9, ((1, 1), (1.6, .3)), .002, lambda t: 1 + .5 * np.exp(-t * 28)) * .8

# D major, warm: Dmaj9, Bm7, Gmaj9, A6
CHORDS = [(38, (62, 66, 69, 73, 76)), (35, (59, 62, 66, 69, 73)), (31, (59, 62, 66, 69, 74)), (33, (57, 61, 64, 69, 73))]
RIFF = [(0, 0), (.75, 2), (1.25, 4), (1.5, 3), (2.25, 1), (2.75, 3), (3.25, 4), (3.5, 2)]       # in beats, which note of the chord
B, BAR = .5, 2.0
chord = lambda bar: CHORDS[bar % 4]
beats = []


def drum(at, x, gain=1, pan=0, send=0, where='dry'): put(where, x, at, gain, pan, send)
def thump(at, gain=1): beats.append(at); drum(at, kick(), gain)


final = SCORE.index('o') + 1; drops = [i for i in range(1, len(SCORE)) if SCORE[i - 1] == 'b' and SCORE[i] in 'fh']
for bar, mode in enumerate(SCORE):
    at, (root, notes) = bar * BAR, chord(bar)
    calm, groove, still, build, full = (mode in m for m in ('c', 'g', 's', 'b', 'fh')); last = SCORE[bar + 1:bar + 2] != mode; near = next((d - bar for d in drops if d > bar), 9)
    # the riff
    if bar < final and not (build and near == 1):
        for i, (b, n) in enumerate(RIFF):
            if calm and (bar == 0 and i < 1 or i % 2): continue
            if calm and last and b >= 3: continue
            if build and near == 2 and i % 2: continue
            up = 12 if (full or groove and bar % 4 == 3) and i % 3 == 2 else 0
            put('duck', pluck(notes[n] + 12 + up), at + b * B, (.34 if calm or still else .3 if groove else .36), -.35 + .7 * (i % 3) / 2, .35)
            if (groove or full) and i % 2 == 0: put('duck', pluck(notes[n] + up, .5), at + b * B + .375, .11, .5 - (i % 4) * .33, .5)
    # the bed under it
    if not (build and near == 1 or bar > final): put('duck', band(pad(notes[:4] if not full else notes, BAR + .55, 3.2 if calm or still else 5 if groove else 4 + 3 * (3 - near) if build else 9), 230), at, .3 if calm else .34 if still else .24 if groove else .3, send=.3)
    if groove or full or bar == final - 1:
        for b, s, o in ((0, .42, 0), (.75, .2, 0), (1.5, .4, 0), (2.5, .2, 12), (3, .4, 0)) if groove else ((0, .24, 0), (.5, .22, 12), (1, .24, 0), (1.5, .22, 12), (2, .24, 0), (2.5, .22, 12), (3, .24, 0), (3.5, .22, 12)):
            put('duck', bass(root + o, s), at + b * B, .3 if groove else .33)
    if groove:
        for b in (0, 1.5, 2) if bar % 2 else (0, 2, 2.75): thump(at + b * B, .6)
        for b in (1, 3): drum(at + b * B, snap(), .62, .05, .35)
        for i in range(8): drum(at + (i + .5) * B / 2 * 1.0, shake(), 1.1 + .5 * (i % 2), .3)
    if full:
        for b in range(2 if mode == 'h' else 4): thump(at + b * B, .78); drum(at + (b + .5) * B, hat(True), .85, .15, .1)
        for b in (1, 3): drum(at + b * B, clap(), .8, 0, .35); drum(at + b * B, snap(), .4, .1, .2)
        for i in range(16): drum(at + i * B / 4, hat(), .55 + .35 * (i % 4 == 2), -.25)
        for b in (0, .75, 1.5, 2.5, 3.25): put('duck', stab([m + 12 for m in notes[:4]]), at + b * B, .3, send=.35)
        if bar % 2: put('duck', bell(notes[4] + 12), at + 3 * B, .3, .4, .6); put('duck', bell(notes[3] + 12), at + 3.5 * B, .26, -.4, .6)
    if still and not last: thump(at, .5)

# the build to a drop: a roll that quickens, wind that climbs, then nothing for a breath
for D in (d * BAR for d in drops):
    t = D - 2.5
    while t < D - .38:
        k = (t - D + 2.5) / 2.12
        drum(t, clap(), .18 + .4 * k, .2 * np.sin(t * 9), .2); drum(t, tom(50 + 14 * k), .16 + .2 * k)
        t += .25 if k < .35 else .125 if k < .75 else .0625
    put('dry', sweep(2.35, 300, 7000, .55, lambda x: x ** 2.2), D - 2.7, .95, 0, .3)
    put('dry', tone(hz(38), 2.3, 0, ((1, .5), (2, .3), (3, .18)), .4, lambda t: 2 ** (t / 2.3 * 2)) * np.linspace(0, 1, int(SR * 2.3)) ** 1.6, D - 2.68, .2, 0, .4)
# and the close: the chord, and a long tail
Z = final * BAR
for i, m in enumerate((62, 66, 69, 74, 78, 81)): put('duck', bell(m, 4), Z + i * .035, .4, -.5 + i * .2, .7)
put('duck', pad((50, 57, 62, 66, 69), 4.3, 5, .02, 3), Z, .5, send=.4); put('duck', bass(26, 2.8) * np.exp(-T(2.8) * 1.1), Z, .7); thump(Z, .9)
put('duck', bell(86, 2.2), Z + 2.05, .22, .3, .8)


# --- the effects ----------------------------------------------------------------------------
def boom(): t = T(1.6); return (np.tanh(np.sin(2 * np.pi * (36 * t + 4.2 * (1 - np.exp(-t * 11)))) * np.exp(-t * 3.2) * 1.8) * .95 + band(rng.standard_normal(len(t)), 60, 1400) * np.exp(-t * 7) * .55)
def slide(s, a, b, g=1): return sweep(s, a, b) * g
def pop(m=74, s=.16): return tone(hz(m), s, 22, ((1, 1), (2, .2)), .001, lambda t: 1 + .9 * np.exp(-t * 60) * -1 + .0)
def ding(notes, gap=.06, s=1.4):
    out = np.zeros(int(SR * (s + gap * len(notes))))
    for i, m in enumerate(notes): x = bell(m, s); j = int(SR * gap * i); out[j:j + len(x)] += x
    return out
def spring(): return tone(hz(57), .75, 4.5, ((1, 1), (2, .35), (3, .15)), .002, lambda t: 1 + .32 * np.exp(-t * 5) * np.sin(2 * np.pi * 13 * t) + .25 * np.exp(-t * 18))
def giggle():
    out = np.zeros(int(SR * .7))
    for i, m in enumerate((79, 76, 78, 74)): x = tone(hz(m), .11, 14, ((1, 1), (2, .4), (3, .12)), .006, lambda t: 1 + .18 * np.sin(np.pi * t / .11)); j = int(SR * .125 * i); out[j:j + len(x)] += x * (1 - i * .15)
    return out
def ticks(n, s, f):                                                       # a lot of little things quickly: slats, a page of code
    out = np.zeros(int(SR * (s + .1)))
    for i in range(n): u = i / n; j = int(SR * s * (3 * u * u - 2 * u ** 3)); x = band(rng.standard_normal(int(SR * .03)), f * .6, f * 2.2) * np.exp(-T(.03) * 170); out[j:j + len(x)] += x * (.6 + .4 * np.sin(np.pi * u))
    return out
def slurp(): x = sweep(.75, 500, 2600, .3, lambda t: np.sin(np.pi * t) ** .7 * (.55 + .45 * np.sin(t * 2 * np.pi * 17))); return x * 1.5
def bubble():
    out = np.zeros(int(SR * .7))
    for i, m in enumerate((67, 72, 70, 77)): x = tone(hz(m), .1, 16, ((1, 1),), .004, lambda t: 1 + 5 * t); j = int(SR * (.1 * i + .03 * (i % 2))); out[j:j + len(x)] += x
    return out
def stretch(): return tone(hz(50), .85, .4, ((1, .6), (2, .35), (3, .2)), .05, lambda t: 1 + .9 * (t / .85) ** 1.6 + .02 * np.sin(2 * np.pi * 31 * t)) * np.linspace(.3, 1, int(SR * .85)) * .6

FX = {   # what: (sound, how loud, how much of the room)
    'pop': (lambda: pop(76), .5, .25), 'blip': (lambda: ding((81, 86), .07, .5), .45, .4), 'blink': (lambda: pop(93, .06), .3, .3), 'swish': (lambda: slide(.42, 900, 4200), .42, .2),
    'whoosh': (lambda: slide(.72, 260, 3600, 1.5), .62, .25), 'whip': (lambda: slide(.3, 1500, 6500, 1.3), .5, .2), 'riser': (lambda: sweep(.42, 400, 5200, .5, lambda x: x ** 2.4), .55, .2), 'boom': (boom, .72, .3), 'hit': (lambda: boom()[: int(SR * .5)] * np.linspace(1, 0, int(SR * .5)), .5, .2),
    'click': (lambda: band(rng.standard_normal(int(SR * .025)), 1200, 6000) * np.exp(-T(.025) * 260) * 1.3 + tone(1500, .025, 120) * .5, .6, .12), 'key': (lambda: band(rng.standard_normal(int(SR * .03)), 1400 + rng.random() * 900, 5200) * np.exp(-T(.03) * 200), .5, .1), 'tick': (lambda: tone(2100, .03, 110) * .8, .5, .12),
    'boing': (spring, .5, .2), 'sparkle': (lambda: ding((86, 90, 93, 98, 102), .045, .9), .34, .6), 'ding': (lambda: ding((81, 86, 90), .06), .55, .5), 'womp': (lambda: tone(hz(50), .5, 4, ((1, 1), (2, .5), (3, .3), (4, .15)), .01, lambda t: 1 - .3 * t / .5) * .8, .5, .2),
    'flap': (lambda: np.concatenate([slide(.16, 500, 1800, 1.6), slide(.16, 600, 2000, 1.2)]), .7, .15), 'flip': (lambda: slide(.55, 350, 2600, 1.6), .6, .3), 'type': (lambda: ticks(46, 1.05, 2600), .5, .15), 'slats': (lambda: ticks(9, .3, 1500) * 1.2 + np.pad(slide(.4, 500, 4200, 1.3), (0, 10**6))[: int(SR * .4)], .72, .2),
    'explode': (lambda: sweep(1.3, 3200, 320, .6, lambda x: (1 - x) ** 1.5 * np.minimum(1, x * 30)) * 1.7 + np.pad(boom() * .5, (0, 10**6))[: int(SR * 1.3)], .8, .5), 'plink': (lambda: pluck(int(rng.choice([86, 88, 90, 93, 95])), .5), .32, .5), 'stretch': (stretch, .42, .2), 'giggle': (giggle, .42, .25),
    'slurp': (slurp, .8, .1), 'coin': (lambda: ding((95, 100), .07, .9), .4, .4), 'bubble': (bubble, .5, .35), 'pull': (lambda: sweep(1.1, 5200, 300, .6, lambda x: (1 - x) ** 1.2 * np.minimum(1, x * 14)) * 1.6, .65, .35), 'chirp': (lambda: np.concatenate([tone(hz(91), .09, 14, bend=lambda t: 1 + 2.4 * t), tone(hz(95), .11, 12, bend=lambda t: 1 + 1.6 * t)]), .38, .35),
    'grow': (lambda: sweep(.5, 240, 5200, .6, lambda x: np.sin(np.pi * x ** .8) ** 1.5) * 1.6, .7, .25), 'shrink': (lambda: sweep(.5, 4600, 260, .55, lambda x: np.sin(np.pi * x ** .7) ** 1.5) * 1.5, .62, .25),
    'suck': (lambda: sweep(.45, 500, 6000, .5, lambda x: x ** 2) * 1.8, .7, .2), 'cheer': (lambda: ding((74, 78, 81, 86, 90, 93), .05, 1.6), .42, .6),
}
cues = film['cues']
unknown = {c[1] for c in cues} - FX.keys()
assert not unknown, f'no sound for {unknown}'
for at, what, gain, pan in cues:
    make, loud, room = FX[what]; x = make()
    lead = {'whoosh': .3, 'riser': .42, 'swish': .12, 'suck': .1, 'flip': .1, 'whip': .08, 'slats': .1, 'grow': .28, 'shrink': .2}.get(what, 0)      # wind is loudest in the middle, so it starts early
    put('dry', x, max(0, at - lead), gain * loud, float(np.clip(pan, -.9, .9)), room)

# --- the room, the mix ----------------------------------------------------------------------
room = np.stack([band(rng.standard_normal(int(SR * 2.4)), 220, 6500) * np.exp(-T(2.4) * 2.9) for _ in 'LR'], 1); room[: int(SR * .012)] = 0
n = N + len(room); wet = np.stack([np.fft.irfft(np.fft.rfft(bus['wet'][:, c], n) * np.fft.rfft(room[:, c], n), n)[:N] for c in (0, 1)], 1) * .02
duck = np.ones(N)
for b in beats: i = int(b * SR); m = min(N - i, int(SR * .3)); duck[i:i + m] = np.minimum(duck[i:i + m], .38 + .62 * (np.arange(m) / (SR * .3)) ** 1.1)
quiet = np.ones(N)
for D in (d * BAR for d in drops): i = int((D - .36) * SR); quiet[i:int((D - .015) * SR)] = .0; quiet[i - 1200:i] = np.linspace(1, 0, 1200)        # the breath before the drop
mix = (bus['duck'] * duck[:, None] * .95 + wet + bus['dry']) * quiet[:, None]
F = np.fft.rfft(mix, axis=0); f = np.maximum(np.fft.rfftfreq(N, 1 / SR), 1); s = lambda c, w: 1 / (1 + (c / f) ** (2 / w))
F *= (s(32, .3) * (1 - .22 * s(110, .6) * (1 - s(420, .6))) * (1 + 1.1 * s(3200, .7)) / (1 + (f / 15500) ** 10))[:, None]          # no rumble, less mud, more air
mix = np.fft.irfft(F, N, axis=0)
mix *= 1.0 / np.percentile(np.abs(mix), 99.7); mix = np.tanh(mix); mix *= .74 / np.abs(mix).max()
fade = int(SR * 1.2); end = int(film['end'] * SR); mix[end - fade:end] *= np.linspace(1, 0, fade)[:, None] ** 1.5; mix = mix[:end]
with wave.open(sys.argv[2], 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype('<i2').tobytes())
rms = [20 * np.log10(np.sqrt(np.mean(mix[int(a * SR):int((a + 2) * SR)] ** 2)) + 1e-9) for a in range(0, film['end'] - 1, 2)]
print('loudness by bar:', ' '.join(f'{v:.0f}' for v in rms)); print('peak', np.abs(mix).max().round(3), 'cues', len(cues))
assert np.isfinite(mix).all() and all(max(rms[d:d + 3]) > max(rms[0:2]) + 3 for d in drops), 'a drop is not louder than the start'
