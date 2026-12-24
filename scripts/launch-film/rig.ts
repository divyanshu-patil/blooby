/**
 * IK, states and the clever parts, on a stork with a bike: 116 seconds. A tutorial that is staged like a launch.
 * Whatever happens in the Studio is the real one used by hand (takes.mjs); the camera, the pointer and the words are drawn here.
 */
import { compile } from 'studio/puppet/compile';
import { parse } from 'studio/puppet/doc';
import { CHARACTERS } from 'studio/puppet/characters';
import { Actor, along, blinkAt, BRAND, clamp, cue, docs, el, Face, film, GREY, H, INK, inv, io, mix, outQ, place, Pointer, px, say, scene, see, show, sp, tf, View, W, words, type Does, type Rect } from './stage';
import copy from './out/take/copy/take.json';
import deliver from './out/take/deliver/take.json';
import leg from './out/take/leg/take.json';
import letgo from './out/take/letgo/take.json';
import neck from './out/take/neck/take.json';
import states from './out/take/states/take.json';

const END = 116, SKY = '#8fd3ee', NIGHT = '#16172c', GRASS = '#7cc98f', ROAD = '#4a4c68', CORAL = '#ff7a5c', SUN = '#ffc93d', PAPER = '#ffffff';
const TEXT = CHARACTERS.find((c) => c.id === 'stilt')!.text, swap = (s: string, from: string, to: string) => { if (!s.includes(from)) throw new Error(`Stilt has no "${from}" any more`); return s.split(from).join(to); };
// the film has a road of its own, from one side of the picture to the other
const FREE = swap(TEXT, 'road.o=.5 ', '');
const cast = (id: string, text: string) => docs.set(id, compile(parse(text).puppet));
cast('stilt', FREE);
// the same leg turned by hand, joint by joint, without IK: right at four moments, wrong between them
cast('byhand', `${swap(FREE, 'rot=67.7 ik=footF', 'rot=67.7').replace(/^clip bob[\s\S]*?(?=^clip road)/m, 'clip bob 1000 loop\n  thighF.rot=0@0,20@250,14@500,-31@750,0@1000\n  shinF.rot=0@0,-36@250,2@500,42@750,0@1000\n')}`);

// --- on the road ----------------------------------------------------------------------------
/** where the wheels touch the ground, on the character's own canvas of 800 × 720 */
const FOOT = [348, 688];
class Rider {
  e; view; bones?: SVGSVGElement;
  constructor(p: Element, public a: Actor) { this.e = el(p, 'left:0;top:0;width:800px;height:720px;transform-origin:0 0'); this.view = new View(this.e, a, [0, 0, 800, 720], 'inset:0'); }
  /** its wheels on this point, so big. `xray` 0 → 1: the drawing goes dark and the bones come up, one after another */
  draw(t: number, x: number, y: number, k: number, { xray = 0, lean = 0 } = {}) {
    this.view.draw(t); tf(this.e, `translate(${px(x)},${px(y)}) scale(${k.toFixed(4)}) rotate(${lean}deg) translate(${-FOOT[0]}px,${-FOOT[1]}px)`);
    this.view.e.style.opacity = xray ? String(mix(1, 0.16, clamp(xray * 3))) : '';
    if (!xray) { if (this.bones) this.bones.style.display = 'none'; return; }
    if (!this.bones) { this.bones = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); this.bones.setAttribute('viewBox', '0 0 800 720'); this.bones.style.cssText = 'position:absolute;inset:0;overflow:visible'; this.e.append(this.bones); }
    this.bones.style.display = '';
    const { d, st } = this.a, all = d.parts.flatMap((q: { bone?: number; id: string }, i: number) => (q.bone ? [{ m: st.m[i] as number[], l: q.bone, far: /B$|Far$/.test(q.id) }] : [])).sort((a: { far: boolean }, b: { far: boolean }) => Number(b.far) - Number(a.far));
    const goals = d.parts.flatMap((q: { ik?: number[] }) => (q.ik ? [st.m[q.ik[0]] as number[]] : []));
    this.bones.innerHTML = goals.map((m: number[]) => `<circle cx="${m[4]}" cy="${m[5]}" r="${mix(60, 19, clamp(xray * 2 - 1))}" fill="none" stroke="#ff7a5c" stroke-width="5" opacity="${clamp(xray * 2 - 1)}"/>`).join('') + all.map(({ m, l, far }: { m: number[]; l: number; far: boolean }, i: number) => {
      const on = outQ(clamp(xray * 2.2 - (i / all.length) * 1.1)), at = (x: number, y: number) => `${(m[0] * x + m[2] * y + m[4]).toFixed(1)},${(m[1] * x + m[3] * y + m[5]).toFixed(1)}`, n = l * on;
      return on ? `<g opacity="${far ? 0.5 : 1}"><polygon points="${at(0, 0)} ${at(n * 0.18, 10)} ${at(n, 0)} ${at(n * 0.18, -10)}" fill="${BRAND}" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/><circle cx="${m[4]}" cy="${m[5]}" r="7.5" fill="${NIGHT}" stroke="#fff" stroke-width="3.5"/></g>` : '';
    }).join('');
  }
}
/** hills that pass, and a road */
class Land {
  e; sky; hills; near; road;
  constructor(p: Element, public ground: number, sky = SKY) {
    this.e = el(p, `left:0;right:0;top:0;height:${H + 300}px;overflow:hidden`); this.sky = el(this.e, `inset:0;background:${sky}`);
    const wave = (h: number, fill: string, bumps: [number, number, number][]) => el(this.e, `left:0;top:${ground - h}px;width:5760px;height:${h}px`, `<svg width="5760" height="${h}" viewBox="0 0 5760 ${h}" style="display:block;overflow:visible">${[0, 1920, 3840].flatMap((x) => bumps.map(([cx, rx, ry]) => `<ellipse cx="${x + cx}" cy="${h}" rx="${rx}" ry="${ry}" fill="${fill}"/>`)).join('')}</svg>`);
    this.hills = wave(330, '#b7e3c3', [[260, 420, 210], [900, 520, 300], [1560, 460, 180]]); this.near = wave(210, GRASS, [[100, 340, 110], [760, 460, 170], [1420, 420, 120], [1840, 300, 140]]);
    this.road = el(this.e, `left:0;right:0;top:${ground - 6}px;bottom:0;background:${ROAD}`, `<svg width="1920" height="${H - ground}" style="display:block"><line x1="0" x2="1920" y1="96" y2="96" stroke="#fff" stroke-opacity=".75" stroke-width="12" stroke-dasharray="120 90"/></svg>`);
  }
  draw(gone: number) { tf(this.hills, `translateX(${px(-((gone * 0.05) % 1920))})`); tf(this.near, `translateX(${px(-((gone * 0.16) % 1920))})`); this.road.querySelector('line')!.setAttribute('stroke-dashoffset', String(gone % 210)); }
}
const riding: Does[] = [[-9, 'progress', 20]];

// --- the Studio, with a camera ----------------------------------------------------------------
interface Raw { frames: number[]; keys: [number, string[]][]; steps: [number, string][]; trace: number[][] }
const pictures = new Map<string, Promise<ImageBitmap>>();
const picture = (key: string) => {
  if (!pictures.has(key)) { if (pictures.size > 14) pictures.delete(pictures.keys().next().value!); pictures.set(key, new Promise((ok, no) => { const m = new Image(); m.onload = () => createImageBitmap(m).then(ok, no); m.onerror = () => no(new Error(key)); m.src = `take/${key}.jpg`; })); }
  return pictures.get(key)!;
};
/** what the window is seen through; words and keys go under it, so nothing is covered */
const PANE: Rect = [48, 44, 1824, 826], WIDEST = PANE[2] / 1440;
/** a moment of a take: so long after something was begun in it */
type When = [step: string, later?: number];
interface Plan { from: number; to: number; way: [film: number, when: When][]; cam: [film: number, x: number, y: number, zoom: number][]; says: [film: number, text: string][] }
function studio(name: string, raw: Raw, z: number, { from, to, way, cam, says }: Plan) {
  scene(from, to, z, (root) => {
    root.style.background = PAPER;
    const pane = el(root, `overflow:hidden;background:${INK};box-shadow:0 30px 80px -20px rgba(0,0,0,.45)`), win = el(pane, 'left:0;top:0;width:1440px;height:900px;transform-origin:0 0'), canvas = document.createElement('canvas'), g = (canvas.width = 2880, canvas.height = 1800, canvas.style.cssText = 'width:1440px;height:900px;display:block', win.append(canvas), canvas.getContext('2d')!);
    place(pane, PANE, 30);
    const inTake = ([step, later = 0]: When) => { const s = raw.steps.find((q) => q[1] === step); if (!s) throw new Error(`${name} has no step "${step}"`); return s[0] + later; };
    const path = way.map(([f, w]) => [f, inTake(w)]), then = (t: number) => { let i = path.findLastIndex((p) => p[0] <= t); i = clamp(i, 0, path.length - 2); const [a, b] = [path[i], path[i + 1]]; return b[0] === a[0] ? b[1] : mix(a[1], b[1], clamp((t - a[0]) / (b[0] - a[0]))); };
    /** when the film shows this moment, or never */
    const shown = (s: number) => { for (let i = 1; i < path.length; i++) { const [a, b] = [path[i - 1], path[i]]; if (b[0] > a[0] && s >= a[1] && s < b[1]) return a[0] + ((s - a[1]) / (b[1] - a[1])) * (b[0] - a[0]); } return null; };
    const p = new Pointer(root), end = to - 0.02;
    p.presses = raw.trace.filter((q) => q[3] === 1).map((q) => shown(q[0])).filter((t): t is number => t !== null); for (const t of p.presses) cue(t, 'click', 0.55);
    // the same keys again and again are one with a number beside it
    const caps: { t: number; last: number; n: number; keys: string[]; e: HTMLElement; count: HTMLElement; at: number[] }[] = [];
    for (const [s, keys] of raw.keys) {
      const t = shown(s); if (t === null) continue;
      const was = caps.at(-1); cue(t, 'key', 0.8);
      if (was && was.keys.join() === keys.join() && t - was.last < 1) { was.n++; was.last = t; was.at.push(t); continue; }
      const e = el(root, 'right:64px;top:904px;display:none;gap:16px;align-items:center;transform-origin:100% 50%', keys.map((k) => `<span style="display:inline-block;min-width:58px;padding:0 26px;font:700 58px/112px Flex;text-align:center;color:${INK};background:${BRAND};border-radius:24px;box-shadow:inset 0 -8px 0 #0003">${k}</span>`).join('')), count = document.createElement('span');
      count.style.cssText = `font:700 44px Flex;color:${GREY}`; e.append(count); caps.push({ t, last: t, n: 1, keys, e, count, at: [t] });
    }
    const lines = says.map(([t, text]) => ({ t, w: words(root, text, { x: 64, y: 962, size: 66, left: true }) })); for (const l of lines) cue(l.t, 'swish', 0.22, -0.4);
    let was = -1;
    return async (t) => {
      const s = then(t), i = Math.max(0, raw.frames.findLastIndex((f) => f <= s));
      if (i !== was) { g.drawImage(await picture(`${name}/${String(i).padStart(4, '0')}`), 0, 0, 2880, 1800); was = i; }
      let [, x, y, zoom] = cam[0]; for (const c of cam.slice(1)) { const k = io(inv(t, c[0], c[0] + 1)); x = mix(x, c[1], k); y = mix(y, c[2], k); zoom = mix(zoom, c[3], k); }
      zoom = Math.max(zoom, WIDEST); const vw = PANE[2] / zoom / 2, vh = PANE[3] / zoom / 2; x = clamp(x, vw, 1440 - vw); y = clamp(y, vh, 900 - vh);
      // it comes in from below, and is gone in a blink: the next thing is already there
      const up = (1 - sp(t, from, 1.5, 0.9)) * 1000;
      tf(pane, `translateY(${px(up)})`); tf(win, `translate(${px((vw - x) * zoom)},${px((vh - y) * zoom)}) scale(${zoom.toFixed(4)})`);
      let j = raw.trace.findIndex((q) => q[0] > s); if (j < 0) j = raw.trace.length - 1; const a = raw.trace[Math.max(0, j - 1)], b = raw.trace[j], k = b[0] - a[0] < 0.12 ? inv(s, a[0], b[0]) : s >= b[0] ? 1 : 0, X = PANE[0] + PANE[2] / 2 + (mix(a[1], b[1], k) - x) * zoom, Y = PANE[1] + PANE[3] / 2 + (mix(a[2], b[2], k) - y) * zoom + up;
      p.draw(t, X > PANE[0] && Y < PANE[1] + PANE[3] - 10 && X < PANE[0] + PANE[2] && Y > PANE[1] ? from : 1e9, end, [X, Y]);
      caps.forEach((c, n) => { const n2 = c.at.filter((q) => q <= t).length, last = c.at[Math.max(0, n2 - 1)], out = Math.min(last + 2.3, (caps[n + 1]?.t ?? 1e9) - 0.12), o = t < c.t || t > out + 0.12 ? 0 : 1 - inv(t, out, out + 0.12); c.e.style.display = o ? 'flex' : 'none'; if (!o) return; c.e.style.opacity = String(o); tf(c.e, `scale(${mix(0.6, 1, sp(t, c.t, 3, 0.6)) * (1 + 0.05 * (1 - inv(t, last, last + 0.15)))})`); c.count.textContent = n2 > 1 ? `× ${n2}` : ''; });
      lines.forEach((l, n) => say(l.w, t, l.t, (lines[n + 1]?.t ?? to) - 0.3, 'blur', 0.035));
    };
  });
}

// 0 – 14  two feet on two pedals; who they belong to; what is inside; and how
scene(0, 12.05, 1, (root) => {
  const land = new Land(root, 900), rider = new Rider(root, new Actor('stilt', -2, riding, (T, me) => { if (T > 5) me.eye(1500, 420, 1100, 300, 700); })), dark = el(root, `inset:0;background:${NIGHT}`); root.insertBefore(dark, rider.e);
  const two = words(root, 'Two feet.', { x: 960, y: 925, size: 190, color: '#fff' }), also = words(root, 'Two pedals.', { x: 960, y: 925, size: 190, color: '#fff' }), meet = words(root, 'Meet\nStilt.', { x: 130, y: 330, size: 210, left: true, color: '#fff' });
  const eleven = words(root, 'Eleven bones.', { x: 130, y: 330, size: 150, left: true, color: '#fff' }), keys = words(root, 'Two\nkeyframes.', { x: 130, y: 390, size: 150, left: true, color: '#fff' });
  const line = el(root, 'left:130px;top:640px;width:640px;height:10px;border-radius:5px;background:#ffffff30'), dots = [0, 1].map((k) => el(line, `left:${k * 640 - 24}px;top:-19px;width:48px;height:48px;border-radius:9px;background:${BRAND}`)), head = el(line, 'top:-62px;width:6px;height:134px;margin-left:-3px;border-radius:3px;background:#fff');
  cue(0.35, 'swish', 0.4, -0.4); cue(1.9, 'swish', 0.4, -0.4); cue(3.58, 'riser', 0.7); cue(4, 'boom', 1); cue(4, 'whoosh', 0.9); cue(4.45, 'pop', 0.7); cue(8, 'hit', 0.9); cue(8, 'grow', 0.6); for (let i = 0; i < 11; i++) cue(8.12 + i * 0.07, 'plink', 0.5, -0.6 + i * 0.12); cue(10, 'pop', 0.8, -0.3); cue(10.25, 'ding', 0.7);
  return (t) => {
    // close enough to see the laces, then all of it
    const k = sp(t, 4, 1.25, 0.82), push = 1 + 0.12 * io(inv(t, 0, 4)), size = mix(4 * push, 1.14, k), x = mix(960 + 27 * 4 * push, 1300, k), y = mix(760, 900, k), dive = io(inv(t, 7.9, 8.3));
    land.draw(1260 * 1.14 * t); tf(land.e, `translateY(${px(y - 900)})`); land.road.querySelector('line')!.style.opacity = String(clamp(k * 2 - 1)); rider.draw(t, x, y + dive * 40, size * (1 + 0.1 * dive), { xray: inv(t, 8, 9.4) }); see(dark, inv(t, 7.95, 8.15));
    say(two, t, 0.35, 1.75, 'rise', 0.08); say(also, t, 1.9, 3.7, 'rise', 0.08); say(meet, t, 4.4, 7.7, 'pop', 0.12); say(eleven, t, 8.15, 9.75, 'blur', 0.08); say(keys, t, 10, 11.9, 'pop', 0.1);
    show(line, t > 10.05); if (t > 10.05) { tf(line, `scaleX(${sp(t, 10.05, 1.8, 0.9)})`); dots.forEach((d, i) => tf(d, `rotate(45deg) scale(${sp(t, 10.15 + i * 0.12, 2.4, 0.5)})`)); head.style.left = px((t % 1) * 640); }
  };
});
scene(12, 14.05, 3, (root) => {
  root.style.background = BRAND;
  const how = words(root, 'Here’s how.', { x: 960, y: 540, size: 260 });
  cue(12, 'whip', 0.8); cue(12.05, 'hit', 0.6);
  return (t) => { root.style.clipPath = `inset(${(1 - outQ(inv(t, 12, 12.35))) * 100}% 0 0 0)`; say(how, t, 12.12, 13.7, 'pop', 0.12); };
});

// 14 – 20  the idea: turn the joints yourself, or place the foot
scene(14, 20.05, 4, (root) => {
  root.style.background = PAPER;
  const top = words(root, 'You place the foot.', { x: 960, y: 120, size: 104 }), next = words(root, 'IK works out the leg.', { x: 960, y: 120, size: 104 });
  const card = (x: number, color: string, who: string, label: string) => { const e = el(root, `left:${x}px;top:230px;width:840px;height:640px;border-radius:64px;overflow:hidden;background:${color}`), r = new Rider(e, new Actor(who, 10, riding)); return { e, r, w: words(root, label, { x: x + 420, y: 950, size: 58 }), ring: el(e, 'width:190px;height:190px;margin:-95px;border-radius:50%;border:11px solid #e8483a;box-sizing:border-box') }; };
  const a = card(90, '#e9e9ee', 'byhand', '*By hand:* the foot slips off'), b = card(990, SKY, 'stilt', '*With IK:* it stays on');
  cue(14.05, 'slats', 0.6); cue(14.5, 'pop', 0.5, -0.5); cue(14.75, 'pop', 0.5, 0.5); cue(16.1, 'womp', 0.55, -0.5); cue(17.2, 'swish', 0.4); cue(17.3, 'ding', 0.6, 0.5);
  return (t) => {
    say(top, t, 14.1, 16.9, 'blur', 0.06); say(next, t, 17.1, 19.8, 'blur', 0.06);
    [a, b].forEach((c, i) => {
      const k = sp(t, 14.15 + i * 0.22, 1.6, 0.75); tf(c.e, `translateY(${px((1 - k) * 1000)})`); c.r.draw(t, 480 - 60, 600 + 92, 1.55); say(c.w, t, 15 + i * 0.9, 19.8, 'blur', 0.05);
      // how far the end of the leg is from the pedal
      const { d, st } = c.r.a, at = (id: string) => d.parts.findIndex((q: { id: string }) => q.id === id), s = st.m[at('shinF')], f = st.m[at('footF')], far = Math.hypot(s[0] * 114 + s[4] - f[4], s[1] * 114 + s[5] - f[5]);
      see(c.ring, i ? 0 : clamp((far - 9) / 14) * inv(t, 15, 15.5)); c.ring.style.left = px(420 + (f[4] - FOOT[0]) * 1.55); c.ring.style.top = px(692 + (f[5] - FOOT[1]) * 1.55);
    });
  };
});

// 20 – 46  a leg, in the Studio
studio('leg', leg as unknown as Raw, 5, {
  from: 20, to: 46.05,
  way: LEG_WAY(), cam: [[20, 720, 450, 1.27], [20.9, 640, 480, 2], [26.2, 1010, 330, 1.7], [28.9, 380, 470, 1.75], [31.6, 900, 400, 1.7], [34.9, 850, 560, 1.65], [37.3, 870, 418, 1.6], [42.1, 760, 330, 1.6]],
  says: [[20.4, 'Draw two bones: *hip, knee, ankle.*'], [25.8, 'Bind the leg to them.'], [28.8, 'Hang the feathers on the thigh.'], [31.8, 'Click IK. *It finds the foot.*'], [35.2, 'A clip, one second long.'], [37.7, 'Turn the crank: *0, then 360.*'], [42.3, 'Play.']],
});
function LEG_WAY(): Plan['way'] {
  return [[20, ['rig', -0.1]], [21.2, ['bones', -0.7]], [21.2, ['bones', -0.35]], [25.6, ['names', -0.75]], [25.6, ['bind', 0]], [28.7, ['hang', -0.1]], [31.7, ['ik', -0.05]], [35.1, ['clip', 0]], [37.5, ['first', -0.05]], [42.3, ['play', -0.05]], [46.1, ['play', 3.4]]];
}
scene(46, 50.05, 6, (root) => {
  const land = new Land(root, 900, CORAL), rider = new Rider(root, new Actor('stilt', 40, riding)), nobody = words(root, 'Nobody\nanimated\nthe knee.', { x: 120, y: 400, size: 186, left: true, color: '#fff' });
  cue(46, 'boom', 1); cue(46, 'whoosh', 0.8);
  return (t) => { const k = sp(t, 46, 1.5, 0.8); land.draw(1260 * 1.7 * t); rider.draw(t, mix(2300, 1290, k), 1010, 1.72); tf(land.e, `scale(${mix(1.12, 1, k)})`); say(nobody, t, 46.25, 49.75, 'pop', 0.14, 'side'); };
});

// 50 – 58  what copies
studio('copy', copy as unknown as Raw, 7, {
  from: 50, to: 55.55,
  way: [[50, ['back', 0]], [54, ['front', -0.1]], [54, ['play', 0.9]], [55.6, ['play', 2.6]]], cam: [[50, 720, 450, 1.27], [50.4, 1130, 210, 1.9], [53.6, 700, 330, 1.4]],
  says: [[50.3, 'The wheels copy the crank, times two.']],
});
scene(55.5, 58.05, 8, (root) => {
  root.style.background = SUN;
  const rider = new Rider(root, new Actor('stilt', 50, riding)), one = words(root, 'One\nturns.', { x: 110, y: 400, size: 200, left: true }), rest = words(root, 'The rest\nfollow.', { x: 110, y: 400, size: 200, left: true });
  cue(55.5, 'hit', 0.8); cue(55.5, 'whip', 0.6); cue(56.7, 'swish', 0.4);
  return (t) => { const k = sp(t, 55.5, 1.6, 0.8); rider.draw(t, 1350, mix(1900, 1030, k), 1.9); say(one, t, 55.6, 56.5, 'pop', 0.1); say(rest, t, 56.7, 57.85, 'pop', 0.08); };
});

// 58 – 68  the neck
studio('neck', neck as unknown as Raw, 9, {
  from: 58, to: 64.55,
  way: [[58, ['ik', 0]], [59.3, ['three', -0.35]], [60.6, ['drag', -0.1]], [60.6, ['drag', 0.75]], [64.6, ['drag', 5.6]]], cam: [[58, 1040, 250, 1.6], [60.3, 640, 300, 1.6]],
  says: [[58.2, 'Three neck bones reach for the head.'], [60.8, 'Now move the body.']],
});
scene(64.5, 68.05, 10, (root) => {
  const land = new Land(root, 900, '#b9a5f5'), rider = new Rider(root, new Actor('stilt', 60, riding)), line = el(root, 'left:0;height:7px;border-radius:4px;background:repeating-linear-gradient(90deg,#fff 0 34px,transparent 34px 58px)'), stays = words(root, 'The head\nstays level.', { x: 120, y: 430, size: 150, left: true, color: '#fff' });
  cue(64.5, 'whoosh', 0.7); cue(64.7, 'grow', 0.4); for (const b of [65, 65.5, 66, 66.5, 67, 67.5]) cue(b, 'boing', 0.16, 0.3);
  return (t) => { const k = sp(t, 64.5, 1.5, 0.85), y = 960, s = 1.32; land.draw(1260 * s * t); rider.draw(t, mix(2200, 1270, k), y, s); line.style.top = px(y + (113 - FOOT[1]) * s); line.style.width = px(1920 * outQ(inv(t, 64.8, 65.6))); say(stays, t, 65, 67.8, 'blur', 0.07); };
});

// 68 – 78  letting go
studio('letgo', letgo as unknown as Raw, 11, {
  from: 68, to: 76.05,
  way: [[68, ['hold', 2.2]], [69.1, ['hold', 3.4]], [69.1, ['off', -0.05]], [70.5, ['off', 3]], [73.5, ['off', 6.3]], [73.5, ['play', -0.05]], [76.1, ['play', 2.55]]], cam: [[68, 1100, 560, 1.55], [69.4, 1010, 430, 1.6], [73.5, 720, 270, 1.75]],
  says: [[68.2, 'To wave, let go of the bar: *key IK from 1 to 0.*'], [73.6, 'Play.']],
});
scene(76, 78.05, 12, (root) => {
  root.style.background = '#ff9ec2';
  const rider = new Rider(root, new Actor('stilt', 72, [...riding, [76.1, 'hello']])), hi = words(root, 'Hi.', { x: 330, y: 470, size: 420, color: '#fff' });
  cue(76, 'boom', 0.6); cue(76.2, 'chirp', 0.8, 0.2); cue(76.2, 'flap', 0.5); cue(76.9, 'flap', 0.45);
  return (t) => { const k = sp(t, 76, 1.6, 0.72); rider.draw(t, 1210, mix(1900, 1040, k), 1.42); say(hi, t, 76.2, 77.85, 'pop', 0.1); };
});

// 78 – 88  when
studio('states', states as unknown as Raw, 13, {
  from: 78, to: 88.05,
  way: [[78, ['page', 0.5]], [79.2, ['line', -0.05]], [81.2, ['when', -0.05]], [84.4, ['try', 0]], [85.3, ['try', 0.95]], [87, ['try', 2.6]], [88.1, ['try', 3.7]]], cam: [[78, 720, 640, 1.27], [79, 560, 650, 2], [81.2, 1180, 300, 1.75], [84.3, 520, 330, 1.42]],
  says: [[78.2, 'Now say when.'], [79.6, 'Draw a line from riding to sprinting.'], [81.6, 'When progress is 80 or more.'], [84.6, 'Be the app: move progress.']],
});

// 88 – 100  an app sends one number
scene(88, 96.05, 14, (root) => {
  root.style.background = PAPER;
  const at = (t: number) => (t < 89.4 ? 0 : t < 95.9 ? Math.round(mix(1, 99, inv(t, 89.4, 95.9) ** 0.9)) : 100), sends: Does[] = []; for (let t = 89.4, was = -1; t < 96; t += 0.05) { const v = at(t); if (v !== was) sends.push([t, 'progress', was = v]); }
  const phone = el(root, `left:1130px;top:60px;width:560px;height:1160px;border-radius:92px;background:#fff;box-shadow:0 0 0 14px ${INK},0 50px 120px -10px rgba(0,0,0,.4);overflow:hidden`), stage = el(phone, `left:0;top:0;width:560px;height:560px;overflow:hidden;background:${SKY}`), rider = new Rider(stage, new Actor('stilt', 86, sends));
  el(phone, `left:195px;top:24px;width:170px;height:46px;border-radius:23px;background:${INK}`);
  const NOW = ['Packing your order', 'On its way', 'Almost there'], title = el(phone, `left:48px;top:606px;font:700 52px/1.1 Flex;letter-spacing:-.03em;color:${INK}`), eta = el(phone, `left:48px;top:676px;font:400 34px/1.2 Flex;color:${GREY}`), bar = el(phone, 'left:48px;top:752px;width:464px;height:22px;border-radius:11px;background:#ececf0;overflow:hidden'), full = el(bar, `left:0;top:0;height:22px;border-radius:11px;background:${CORAL}`);
  el(phone, 'left:48px;top:822px;width:464px;height:2px;background:#ececf0'); el(phone, `left:48px;top:848px;width:84px;height:84px;border-radius:24px;background:${BRAND}`); el(phone, `left:154px;top:852px;font:700 32px/1.25 Flex;color:${INK}`, 'Two eyes, one box'); el(phone, `left:154px;top:894px;font:400 28px/1.25 Flex;color:${GREY}`, 'Order 1048');
  const face = new Face(phone);
  const one = words(root, 'Your app\nsends one\nnumber.', { x: 130, y: 370, size: 168, left: true }), code = el(root, `left:130px;top:760px;padding:0 44px;border-radius:34px;font:500 46px/120px Code;letter-spacing:-.02em;color:#fff;background:${INK};white-space:pre`);
  cue(88, 'whoosh', 0.7, 0.4); cue(88.5, 'pop', 0.6, 0.5); cue(89.4, 'click', 0.7, -0.4); cue(94.6, 'swish', 0.5, 0.4); for (let t = 89.6; t < 95.8; t += 0.5) cue(t, 'tick', 0.35, 0.4);
  return (t) => {
    const k = sp(t, 88.1, 1.5, 0.78), v = at(t), s = v ? (v >= 80 ? 2 : 1) : 0; tf(phone, `translateY(${px((1 - k) * 1200)})`);
    rider.draw(t, 262, 532, 0.63); if (title.textContent !== NOW[s]) title.textContent = NOW[s]; eta.textContent = v ? `${Math.max(1, Math.ceil((100 - v) / 8))} min` : 'Any minute now'; full.style.width = px(464 * (v / 100)); face.draw([48, 848, 84, 84], 24, BRAND, { mark: 1, open: blinkAt(t, 90.4, 93.1) });
    say(one, t, 88.35, 95.8, 'rise', 0.09, 'side'); see(code, inv(t, 89.1, 89.3) * (1 - inv(t, 95.7, 95.9))); tf(code, `scale(${mix(0.8, 1, sp(t, 89.1, 2.2, 0.6))})`); code.innerHTML = `stilt.set(<span style="color:${BRAND}">'progress'</span>, <span style="color:#7fd8a5">${v}</span>)`;
  };
});
scene(96, 100.05, 15, (root) => {
  const land = new Land(root, 900, '#3fae85'), rider = new Rider(root, new Actor('stilt', 90, [[-9, 'progress', 90], [94.62, 'progress', 100]])), done = words(root, 'Delivered.', { x: 120, y: 300, size: 230, left: true, color: '#fff' });
  land.hills.style.opacity = land.near.style.opacity = '.45';
  cue(96, 'boom', 1); cue(96, 'explode', 0.45); cue(96.05, 'cheer', 0.9); cue(96.9, 'sparkle', 0.6, 0.4); cue(98.3, 'sparkle', 0.5, 0.4);
  return (t) => { const k = sp(t, 96, 1.4, 0.8); land.draw(90000); rider.draw(t, mix(1300, 1260, k), 960, mix(2.2, 1.18, k)); say(done, t, 96.15, 99.8, 'pop', 0.1, 'side'); };
});

// 100 – 110  two layers at once; one file; any colours
scene(100, 103.05, 16, (root) => {
  const land = new Land(root, 900, '#5b8def'), taps = [101], rider = new Rider(root, new Actor('stilt', 92, [...riding, ...taps.map((t) => [t, 'hello'] as Does)])), tap = words(root, 'Tap. It waves,\nand keeps\npedalling.', { x: 120, y: 330, size: 140, left: true, color: '#fff' }), p = new Pointer(root); p.presses = taps;
  cue(100, 'whoosh', 0.8); for (const t of taps) { cue(t, 'click', 1, 0.3); cue(t + 0.05, 'chirp', 0.6, 0.3); }
  return (t) => { const k = sp(t, 100, 1.5, 0.82); land.draw(1260 * 1.3 * t); rider.draw(t, mix(2300, 1290, k), 970, 1.3); say(tap, t, 100.3, 102.85, 'rise', 0.07, 'side'); p.draw(t, 100.3, 102.6, along([[100.3, 1700, 1180], [100.9, 1235, 560], [101.6, 1240, 570], [102.5, 1700, 1200]], t)); };
});
studio('deliver', deliver as unknown as Raw, 17, {
  from: 103, to: 106.35, way: [[103, ['page', 1.2]], [106.1, ['page', 4.3]]], cam: [[103, 1050, 280, 1.55], [104, 1130, 230, 1.85]], says: [[103.2, 'Take it with you: *one file.*']],
});
const PALETTES: Record<string, string>[] = [{}, { frame: '#ff4f6d', frameD: '#d93853', sun: '#8fd3ee', scarf: '#2f62e8' }, { frame: '#3fae85', frameD: '#2d8c69', sun: '#ff9ec2', scarf: '#ffc93d' }, { frame: '#8e5cf0', frameD: '#7044cf', sun: '#ff7a5c', scarf: '#3fae85' }, { frame: '#ff7a3d', frameD: '#dc5d22', sun: '#7fe0c0', scarf: '#8e5cf0' }];
PALETTES.forEach((c, i) => cast(`team${i}`, Object.entries(c).reduce((s, [k, v]) => s.replace(new RegExp(`(\\b${k}=)#\\w{6}`), `$1${v}`), FREE)));
scene(105.7, 110.05, 18, (root) => {
  const bands = [SUN, '#8fd3ee', '#ffb3cf'].map((c, i) => el(root, `left:0;width:${W}px;top:${i * 360}px;height:361px;overflow:hidden;background:${c}`)), team = bands.flatMap((b, r) => Array.from({ length: 4 }, (_, i) => ({ r, i, rider: new Rider(b, new Actor(`team${(r * 2 + i * 3) % 5}`, 100 - i * 0.37 - r * 0.21, [[-9, 'progress', r === 1 ? 90 : 20]])) })));
  const card = el(root, `left:460px;top:330px;width:1000px;height:420px;border-radius:80px;background:${INK};box-shadow:0 40px 120px rgba(0,0,0,.35)`), size = words(card, '81 KB.', { x: 500, y: 160, size: 190, color: '#fff' }), file = words(card, 'One file. *Every state in it.*', { x: 500, y: 310, size: 58, color: '#fff' });
  cue(105.7, 'slats', 0.8); cue(106, 'boom', 0.8); cue(106.1, 'whoosh', 0.7); cue(107.4, 'pop', 0.9); cue(107.5, 'hit', 0.6);
  return (t) => {
    bands.forEach((b, r) => { tf(b, `translateX(${px((1 - sp(t, 105.7 + r * 0.09, 1.7, 0.9)) * (r % 2 ? -1 : 1) * 1990)})`); });
    for (const { r, i, rider } of team) { const v = r === 1 ? 420 : r ? 215 : 280, x = ((i * 640 + (t - 106) * v + 200) % 2560) - 320; rider.draw(t, x, 344, 0.47); }
    const k = sp(t, 107.35, 2, 0.66); show(card, k > 0); tf(card, `scale(${k})`); say(size, t, 107.5, 1e9, 'pop', 0.1); say(file, t, 107.8, 1e9, 'blur', 0.05);
  };
});

// 110 – 116  the name, and where to take it apart
scene(110, END + 1, 19, (root) => {
  root.style.background = PAPER;
  const ball = new Face(root), name = words(root, 'blooby', { x: 0, y: 330, size: 230, left: true, by: 'letter' }), line = words(root, 'Take Stilt apart in the Studio.', { x: 960, y: 560, size: 72 }), url = words(root, 'blooby-editor.vercel.app/docs/tutorial-stilt', { x: 960, y: 655, size: 44, color: GREY, weight: 400 }), road = el(root, `left:0;right:0;top:1016px;height:64px;background:${INK}`), rider = new Rider(root, new Actor('stilt', 104, [[-9, 'progress', 20], [113.1, 'hello']]));
  let wide = 0;
  cue(110, 'whip', 0.7); cue(110.15, 'pop', 0.9); cue(110.5, 'swish', 0.5); cue(113.15, 'chirp', 0.7);
  return (t) => {
    root.style.clipPath = `circle(${(outQ(inv(t, 110, 110.5)) * 1150).toFixed(1)}px at 960px 540px)`;
    const b = sp(t, 110.1, 2, 0.5), part = sp(t, 110.45, 1.6, 0.86), s = mix(80, 212, b); wide ||= (name.el.style.display = '', name.el.offsetWidth);
    const total = 212 + 42 + wide, cx = mix(960, 960 - total / 2 + 106, part); ball.draw([cx - s / 2, 324 - s / 2, s, s], s / 2, BRAND, { mark: 1, open: clamp(sp(t, 110.35, 3, 0.6)) * blinkAt(t, 112.4, 114.6) });
    name.el.style.left = px(cx + 106 + 42); say(name, t, 110.48, 1e9, 'side', 0.035); say(line, t, 111.2, 1e9, 'blur', 0.05); say(url, t, 111.7, 1e9, 'blur', 0.03);
    tf(road, `scaleX(${outQ(inv(t, 110.6, 111.4))})`); rider.draw(t, mix(-300, 2300, inv(t, 111, 116.2)), 1018, 0.42);
  };
});
//            0      4         14      20              42     46     50       58      64     68        78      84      90      96          110
film(END, 'cc' + 'ggggg' + 'sss' + 'ggggggggggg' + 'bb' + 'ff' + 'gggg' + 'sss' + 'gg' + 'ggggg' + 'sss' + 'ggg' + 'bbb' + 'fffhfff' + 'ooo');
