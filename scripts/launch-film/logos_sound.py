"""The sound of logos.html: a small score in E at 120 to the minute, and something heard at everything seen. Nothing is sampled.
   logos_sound.py cues.json out.wav
   Two notes for two eyes; sixteen for sixteen bars, struck row by row; three threes turning for three orbits, and one low note for
   what they turn round; then all of it at once. The mix is brought to -14 LUFS with its peaks under -1.5 dB."""
import json, sys, wave
import numpy as np

film = json.load(open(sys.argv[1])); SR, END = 48000, film['end']; N = int(SR * (END + 3)); rng = np.random.default_rng(16)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
T = lambda s: np.arange(int(SR * s)) / SR
bus = {k: np.zeros((N, 2)) for k in ('dry', 'duck', 'room')}


def put(x, at, gain=1.0, pan=0.0, room=0.0, to='dry'):
    """`pan` is a place, or two: from there to there while it sounds"""
    e = min(600, len(x)); x = np.concatenate([x[:-e], (x[-e:].T * np.linspace(1, 0, e)).T])      # nothing stops with a click
    if x.ndim == 1:
        a = (np.linspace(*pan, len(x)) if isinstance(pan, tuple) else np.full(len(x), pan)).clip(-1, 1); a = (a + 1) * np.pi / 4
        x = np.stack([x * np.cos(a), x * np.sin(a)], 1) * 1.2
    i = int(round(at * SR)); x = x[max(0, -i):]; i = max(0, i); x = x[: N - i]
    bus[to][i:i + len(x)] += x * gain
    bus['room'][i:i + len(x)] += x * gain * room


def band(x, lo=0, hi=0, soft=.4):
    F = np.fft.rfft(x, axis=0); f = np.maximum(np.fft.rfftfreq(len(x), 1 / SR), 1); g = np.ones(len(f))
    if lo: g /= 1 + (lo / f) ** (2 / soft)
    if hi: g /= 1 + (f / hi) ** (2 / soft)
    return np.fft.irfft((F.T * g).T, len(x), axis=0)


def air(s, path, width=.5, shape=lambda u: np.sin(np.pi * u) ** 2):
    """wind: noise through a band whose pitch follows `path` over 0…1"""
    n = int(SR * s); size, hop = 2048, 256; out = np.zeros(n + size); x = rng.standard_normal(n + size); w = np.hanning(size); f = np.maximum(np.fft.rfftfreq(size, 1 / SR), 1)
    for i in range(0, n, hop): out[i:i + size] += np.fft.irfft(np.fft.rfft(x[i:i + size] * w) * np.exp(-(np.log(f / path(i / n)) / width) ** 2)) * w
    return out[:n] * shape(np.linspace(0, 1, n)) / 5


def tone(f, s, decay, parts=((1, 1),), attack=.002, bend=None):
    t = T(s); f = f * (bend(t) if bend else np.ones(len(t))); ph = 2 * np.pi * np.cumsum(f) / SR
    return sum(a * np.sin(ph * k + k) * np.exp(-t * decay * (.5 + .5 * k)) for k, a in parts) * np.minimum(1, t / attack) * np.minimum(1, (s - t) / .01)


# --- instruments ---------------------------------------------------------------------------------------------------------------
def felt(m, s=1.6, hard=.3):                                       # a hammer in felt on a string and a bar
    f = hz(m); t = T(s); x = tone(f, s, 2.6, ((1, 1), (2.001, .34), (3.004, .13 + .2 * hard), (4.01, .05 + .16 * hard), (6.2, .10 * hard)), .003)
    return (x + band(rng.standard_normal(len(t)), f, f * 5) * np.exp(-t * 90) * .10 * (1 + hard)) * .5
def glass(m, s=2.2): return tone(hz(m), s, 1.9, ((1, 1), (2.76, .22), (5.40, .10), (8.93, .04)), .002) * .4
def wood(m, s=.3): return tone(hz(m), s, 20, ((1, 1), (3.9, .22), (9.2, .05)), .001) * .6
def bass(m, s): t = T(s); x = np.sin(2 * np.pi * hz(m) * t) + .30 * np.sin(4 * np.pi * hz(m) * t) * np.exp(-t * 5) + .12 * np.sin(6 * np.pi * hz(m) * t) * np.exp(-t * 9); return np.tanh(x * 1.3) * np.minimum(1, t / .006) * np.minimum(1, (s - t) / .05) * .6
def pad(notes, s, bright, a=.5, r=.8, open_=None):
    t = T(s); out = np.zeros((len(t), 2)); sweep = np.ones(len(t)) * bright if open_ is None else np.linspace(bright, open_, len(t))
    for m in notes:
        for d, side in ((-.08, 0), (.07, 1), (.018, 0), (-.022, 1)):
            f = hz(m + d); p0 = rng.random() * 6.28
            for k in range(1, 13):
                if f * k > 9000: break
                out[:, side] += np.exp(-(k - 1) / sweep) / k * np.sin(2 * np.pi * f * k * t + p0 * k + .3 * np.sin(2 * np.pi * (.21 + .05 * side) * t))
    return out * (np.minimum(1, t / a) * np.minimum(1, np.maximum(0, s - t) / r))[:, None] ** 1.2 / len(notes) * .4
def kick(): t = T(.4); return np.tanh(np.sin(2 * np.pi * (46 * t + 5.0 * (1 - np.exp(-t * 32)))) * np.exp(-t * 8) * 1.7) * .9 + band(rng.standard_normal(len(t)), 1500, 6000) * np.exp(-t * 350) * .06
def run(notes, step):                                              # a name, letter by letter: the ticks NitroUI has, in a row
    x = np.zeros(int(SR * (len(notes) * step + 1.2)))
    for i, m in enumerate(notes): j = int(i * step * SR); k = wood(m, .12) * .5 + air(.12, up(2500, 4500), .4)[: int(SR * .12)] * .6; x[j:j + len(k)] += k * (.75 + .25 * (i % 3 == 0))
    e = felt(notes[-1] - 12, 1.1, .2); j = int((len(notes) - 1) * step * SR); x[j:j + len(e)] += e[: len(x) - j] * .55; return x
def snap(): t = T(.18); return band(rng.standard_normal(len(t)), 1300, 5200) * (np.exp(-t * 60) + .6 * np.exp(-np.maximum(0, t - .012) * 70) * (t > .012)) * .5
def hat(): t = T(.07); return band(rng.standard_normal(len(t)), 7000) * np.exp(-t * 60) * .3
def shaker(): t = T(.10); return band(rng.standard_normal(len(t)), 4800, 10500) * np.sin(np.pi * t / .10) ** 2 * .2
def boom(s=2.2, f=41.2): t = T(s); return np.tanh(np.sin(2 * np.pi * (f * t + 4.6 * (1 - np.exp(-t * 10)))) * np.exp(-t * 2.4) * 1.6) * .9 + band(rng.standard_normal(len(t)), 50, 900) * np.exp(-t * 6) * .45

# --- the music -----------------------------------------------------------------------------------------------------------------
#        from  for  root  the hand
CHORDS = [(0, 4, 40, (64, 68, 71, 75, 78)), (4, 1, 42, (64, 69, 71, 73, 76)), (5, 1, 35, (64, 66, 69, 71, 76)), (6, 2, 33, (64, 68, 71, 73, 76)), (8, 2, 35, (63, 66, 71, 73, 78)),
          (10, 2, 37, (64, 68, 71, 75, 76)), (12, 1, 33, (64, 69, 71, 73, 76)), (13, 1, 35, (64, 66, 69, 71, 78)), (14, 5.8, 28, (64, 68, 71, 75, 78))]
beats = []
def thump(at, g=1): beats.append(at); put(kick(), at, .62 * g)
for a, s, root, hand in CHORDS:
    if a == 14: break
    bright, to = {0: (1.2, 2.2), 4: (2.2, 3), 5: (3, 6), 8: (2, 7), 12: (4, 5), 13: (5, 9)}.get(a, (4, 3.4))
    put(pad([n - 12 for n in hand[:3]] + list(hand[1:4]), s + .7, bright, .9 if a == 0 else .12, .7, to), a, .52 if a < 4 else .46, room=.35, to='duck')
# two eyes, and what they say
for at, m, g in ((.5, 83, .5), (.75, 88, .5), (1.5, 64, .42), (1.5, 71, .4), (1.5, 76, .36), (2.25, 75, .34), (2.75, 80, .42), (3.0, 83, .36), (3.5, 88, .36), (3.625, 87, .26)): put(felt(m), at, g, .3 * np.sin(m), .5, 'duck')
# the groove, twice: lighter for NitroUI, fuller for React Native
RUN = (0, 2, 4, 3, 1, 4, 2, 3)
for a, full in ((6, 0), (10, 1), (12, 1)):
    for bar_at in (a,):
        for i in range(16):
            at = bar_at + i * .125; root, hand = next((r, h) for s0, s, r, h in CHORDS if s0 <= at < s0 + s)
            if i % 4 == 0 and not (a == 12 and i == 12): thump(at, 1 if full else .85)
            if i % 8 == 4: put(snap(), at, .62, .06, .5)
            put(hat() if i % 4 == 2 else shaker(), at, (.7 if i % 4 == 2 else .55 + .3 * (i % 2)) * (1 if full else .8), .28 if i % 2 else -.2, .08)
            if i % 2 == 0 or full and i % 8 in (3, 7): put(felt(hand[RUN[(i // 2) % 8 if i % 2 == 0 else (i + 2) % 8]] + (12 if full and i % 6 == 4 else 0), 1.1, .5), at, .30 if i % 8 else .38, -.4 + .8 * ((i * 5) % 8) / 7, .38, 'duck')
            if i in (0, 3, 6, 8, 11, 14): put(bass(root + (12 if i in (3, 11) else 0), .32), at, .44, 0, 0, 'duck')
for i in range(3): thump(4 + i * .5, .55 + .1 * i)
# three threes, turning: one voice to an orbit, each a little slower than the last, and round the head they go
for v, (step, up, g) in enumerate(((.125, 12, .22), (1 / 6, 0, .24), (.25, 24, .15))):
    n = int(1.72 / step)
    for i in range(n): at = 8.25 + i * step; u = i / n; put(felt((63, 66, 71, 73, 78)[(i * 2 + v) % 5] + up, .7, .2 + .7 * u), at, g * (.45 + .75 * u), float(.85 * np.sin(2 * np.pi * (at * .62 + v / 3))), .5, 'duck')
for i in range(12): put(hat(), 9.25 + .75 * (1 - (1 - i / 12) ** 1.6), .25 + .5 * i / 12, .5 * np.sin(i), .2)
# the end: all of it, and let it ring
for i, m in enumerate((52, 59, 64, 68, 71, 75, 78, 83)): put(felt(m, 5, .35), 14 + i * .022, .42 - .02 * i, -.6 + .17 * i, .7, 'duck')
for m, at in ((88, 14.5), (87, 14.75), (83, 15.0), (90, 15.25), (95, 15.375)): put(glass(m, 3), at, .16, .35 * np.sin(m * 2), .9, 'duck')
put(pad((52, 59, 64, 68, 71, 75), 5.4, 5, .02, 4.4, 1.2), 14, .62, room=.5, to='duck'); put(bass(28, 3.6) * np.exp(-T(3.6) * .7), 14, .62); put(bass(40, 3) * np.exp(-T(3) * .9), 14, .32); thump(14, 1.1)

# --- what is seen ----------------------------------------------------------------------------------------------------------------
up = lambda a, b: lambda u: a * (b / a) ** u
arch = lambda a, b: lambda u: a * (b / a) ** np.sin(np.pi * u)
FX = {   # name: (sound, how loud, how much of the room, how long before its moment it starts)
    'float': (lambda: air(1.3, arch(300, 900), .6), .55, .5, .2), 'blink': (lambda: np.concatenate([wood(92, .05), np.zeros(900), wood(99, .16)]), .34, .35, .03), 'swell': (lambda: air(.55, up(240, 2600), .6, lambda u: u ** 2.6), .85, .35, .5),
    'bloom': (lambda: boom(1.8), .66, .35, 0), 'turn': (lambda: air(.42, arch(500, 1500), .45), .42, .25, .12), 'wind': (lambda: air(1.15, up(260, 5200), .5, lambda u: u ** 1.8) + .22 * tone(hz(47), 1.15, 0, ((1, .6), (2, .4), (3, .25)), .3, lambda t: 2 ** (t / 1.15 * 2)) * np.linspace(0, 1, int(SR * 1.15)) ** 1.8, .8, .35, 0),
    'slice': (lambda: band(rng.standard_normal(int(SR * .09)), 3200, 11000) * np.exp(-T(.09) * 55) * .8 + tone(3100 + rng.random() * 900, .09, 40) * .25, .34, .4, 0), 'launch': (lambda: air(.62, up(420, 5600), .55, lambda u: np.sin(np.pi * u ** .8) ** 1.6) * 1.5, .95, .3, .16),
    'pass': (lambda: air(.24, up(3600, 1300), .42) * 1.4, .55, .25, .12), 'land': (lambda: wood(int(76 + rng.choice([0, 4, 7, 12]))) * .7 + band(rng.standard_normal(int(SR * .3)), 1500, 7000) * np.exp(-T(.3) * 120) * .25, .42, .3, 0), 'hit': (lambda: boom(1.5) + np.pad(band(rng.standard_normal(int(SR * .5)), 1800, 9000) * np.exp(-T(.5) * 12) * .22, (0, SR)), .62, .45, 0),
    'name': (lambda: run((80, 83, 85, 88, 90, 92, 95, 92, 95, 97, 100), .036), .30, .45, 0), 'pack': (lambda: run((83, 88, 90, 92, 95, 97, 95, 92, 95, 97, 100, 102, 100), .024) + np.pad(felt(76, .9, .2), (0, 99999))[: int(SR * (13 * .024 + 1.2))] * .6, .36, .5, 0),
    'letter': (lambda: wood(int(rng.choice([92, 95, 97, 100])), .12) * .5 + air(.12, up(2500, 4500), .4)[: int(SR * .12)] * .6, .30, .45, 0), 'suck': (lambda: air(.34, up(3800, 700), .5, lambda u: u ** 1.8), .8, .2, .3), 'orbit': (lambda: air(1.75, lambda u: (700 + 1500 * u) * 2 ** (.7 * np.sin(2 * np.pi * (2 * u + 2.2 * u * u))), .4, lambda u: np.sin(np.pi * u ** .7) ** .8 * (.55 + .45 * np.sin(2 * np.pi * (2 * u + 2.2 * u * u)))), .75, .4, 0),
    'cool': (lambda: glass(int(rng.choice([83, 85, 87, 90, 95])), .9), .17, .7, 0), 'core': (lambda: tone(hz(52), .5, 7, ((1, 1), (2, .3)), .003, lambda t: 1 + .7 * (1 - np.exp(-t * 22))), .6, .3, 0), 'roll': (lambda: band(rng.standard_normal(int(SR * .75)), 60, 420) * np.sin(np.pi * np.linspace(0, 1, int(SR * .75)) ** .8) ** 1.2 * (1 + .5 * np.sin(2 * np.pi * 11 * T(.75) * (1.3 - T(.75)))), .75, .15, 0),
    'bump': (lambda: tone(hz(45), .4, 10, ((1, 1), (2, .3)), .002, lambda t: 1 + .6 * np.exp(-t * 40)), .55, .25, 0), 'snick': (lambda: np.concatenate([wood(88, .045), wood(95, .22)]) + np.pad(band(rng.standard_normal(int(SR * .05)), 3500, 11000) * np.exp(-T(.05) * 110) * .5, (0, int(SR * .215)))[: int(SR * .045) + int(SR * .22)], .5, .45, .045),
}
for at, what, gain, pan in film['cues']:
    was = rng.bit_generator.state; make, loud, room, lead = FX[what]; put(make(), at - lead, loud * gain, tuple(pan) if isinstance(pan, list) else pan, room)
    if what in ('name', 'pack'): rng.bit_generator.state = was        # these two came last, and leave every other sound as it was

# --- the room and the mix ----------------------------------------------------------------------------------------------------------
tail = int(SR * 2.8); ir = np.stack([band(rng.standard_normal(tail), 260, 7000) * np.exp(-T(2.8) * 2.5) for _ in 'LR'], 1); ir[: int(SR * .018)] = 0; n = N + tail
wet = np.fft.irfft(np.fft.rfft(bus['room'], n, axis=0) * np.fft.rfft(ir, n, axis=0), n, axis=0)[:N] * .018
duck = np.ones(N)
for b in beats: i = int(b * SR); m = min(N - i, int(SR * .32)); duck[i:i + m] = np.minimum(duck[i:i + m], .48 + .52 * (np.arange(m) / (SR * .32)) ** 1.1)
mix = bus['dry'] + bus['duck'] * duck[:, None] + wet
f = np.maximum(np.fft.rfftfreq(N, 1 / SR), 1); shelf = lambda c, w: 1 / (1 + (c / f) ** (2 / w))
mix = np.fft.irfft(np.fft.rfft(mix, axis=0) * (shelf(30, .3) * (.76 + .24 * shelf(75, .5)) * (1 - .20 * shelf(160, .6) * (1 - shelf(480, .6))) * (1 + .8 * shelf(4200, .8)) / (1 + (f / 16500) ** 10))[:, None], N, axis=0)[: int(SR * END)]
fade = int(SR * 1.1); mix[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 1.6; mix[:240] *= np.linspace(0, 1, 240)[:, None]


def lufs(x):
    """integrated loudness, ITU-R BS.1770: weighted as an ear, the quiet blocks left out"""
    z = lambda b, a: (lambda e: (b[0] + b[1] * e + b[2] * e * e) / (1 + a[0] * e + a[1] * e * e))(np.exp(-2j * np.pi * np.fft.rfftfreq(len(x), 1 / SR) / SR))
    w = z((1.53512485958697, -2.69169618940638, 1.19839281085285), (-1.69065929318241, .73248077421585)) * z((1, -2, 1), (-1.99004745483398, .99007225036621)); y = np.fft.irfft(np.fft.rfft(x, axis=0) * w[:, None], len(x), axis=0) ** 2
    p = np.array([y[i:i + int(.4 * SR)].mean(0).sum() for i in range(0, len(x) - int(.4 * SR), int(.1 * SR))]); l = -.691 + 10 * np.log10(p + 1e-12); p = p[l > -70]; l = l[l > -70]; keep = l > -.691 + 10 * np.log10(p.mean()) - 10
    return -.691 + 10 * np.log10(p[keep].mean())


def limit(x, top):
    """turns down round a peak, a little before it; looks between the samples too"""
    F = np.fft.rfft(x, axis=0); four = np.abs(np.fft.irfft(np.pad(F, ((0, len(x) * 2 + 1 - len(F)), (0, 0))), len(x) * 4, axis=0) * 4).max(1).reshape(-1, 4).max(1)
    g = np.minimum(1, top / np.maximum(four, 1e-9)); w = int(.004 * SR); g = np.lib.stride_tricks.sliding_window_view(np.pad(g, w, constant_values=1), 2 * w + 1).min(1); k = np.hanning(2 * w + 1); return x * np.convolve(np.pad(g, w, mode='edge'), k / k.sum(), 'valid')[:, None]


for _ in range(6): mix = limit(mix * 10 ** ((-14 - lufs(mix)) / 20), 10 ** (-1.6 / 20))
with wave.open(sys.argv[2], 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(((mix + (rng.random(mix.shape) - rng.random(mix.shape)) / 32768) * 32767).round().astype('<i2').tobytes())
rms = lambda a, b: 20 * np.log10(np.sqrt(np.mean(mix[int(a * SR):int(b * SR)] ** 2)) + 1e-9)
print(f'loudness {lufs(mix):.1f} LUFS, peak {20 * np.log10(np.abs(mix).max()):.1f} dB; by bar:', ' '.join(f'{rms(a, a + 1):.0f}' for a in range(int(END))))
assert abs(lufs(mix) + 14) < .4 and np.abs(mix).max() < 10 ** (-1.4 / 20) and rms(6, 8) > rms(2, 4) + 2, 'the mix is not where it should be'
