/**
 * The puppet runtime: plain functions over plain data, nothing imported.
 *
 * `start` makes a state, `tick` moves it on by some milliseconds and leaves each part's matrix,
 * opacity, outline and colours in it, `markup` writes that as SVG. The CLI, the Studio, the web
 * player and the React Native component all run this same file — in React Native on the UI thread,
 * which is what the 'worklet' lines are for (and why each one is written above whatever calls it).
 */

// slots of a part's animated values; scales, trim, blink and sticker multiply, the rest add
// 0 x · 1 y · 2 rot · 3 s · 4 sx · 5 sy · 6 q · 7 o · 8 dash · 9 trim · 10 blink · 11 sticker · 12 z · 13 ik · 14+ weights
const SLOTS = 14;
function mul(slot) { 'worklet'; return (slot > 2 && slot < 7) || (slot > 8 && slot < 12); }

export function ease(e, t) {
  'worklet';
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  switch (e) {
    case 'linear': return t;
    case 'hold': return 0;
    case 'in': return t * t * t;
    case 'out': return 1 - (1 - t) * (1 - t) * (1 - t);
    case 'back': { const u = t - 1; return 1 + 2.7 * u * u * u + 1.7 * u * u; }
    case 'elastic': return 1 + Math.pow(2, -9 * t) * Math.sin((t * 9 - 0.75) * 2.0944);
    case 'bounce': { const n = 7.5625; if (t < 0.3636) return n * t * t; if (t < 0.7273) { const u = t - 0.5455; return n * u * u + 0.75; } if (t < 0.9091) { const u = t - 0.8182; return n * u * u + 0.9375; } const u = t - 0.9545; return n * u * u + 0.984375; }
    case 'io': case undefined: case null: return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(2 - 2 * t, 3) / 2;
  }
  // [x1, y1, x2, y2]: a curve drawn by hand
  let lo = 0, hi = 1, u = t;
  for (let i = 0; i < 14; i++) { const v = 1 - u, x = 3 * v * v * u * e[0] + 3 * v * u * u * e[2] + u * u * u; if (x < t) lo = u; else hi = u; u = (lo + hi) / 2; }
  const v = 1 - u;
  return 3 * v * v * u * e[1] + 3 * v * u * u * e[3] + u * u * u;
}

function rgba(c) {
  'worklet';
  if (typeof c !== 'string') return c;
  const h = c.length < 6 ? c.slice(1).split('').map((x) => x + x).join('') : c.slice(1);
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length > 6 ? parseInt(h.slice(6, 8), 16) / 255 : 1];
}
function css(c) { 'worklet'; return c[3] < 1 ? `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${Math.round(c[3] * 1000) / 1000})` : `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`; }

/** A colour with others mixed over it. A gradient has nothing mixed into it: what it turns into is drawn over it (`ov`). */
function paint(st, list, w, from) {
  'worklet';
  if (!list) return null;
  const base = st.cols[list[0]];
  if (!Array.isArray(base)) return base.none ? 'none' : `url(#${list[0]})`;
  let c = base;
  for (let i = 1; i < list.length; i++) {
    const k = Math.min(1, Math.max(0, w[from + i - 1])), to = st.cols[list[i]];
    if (k > 0.001 && Array.isArray(to)) c = [c[0] + (to[0] - c[0]) * k, c[1] + (to[1] - c[1]) * k, c[2] + (to[2] - c[2]) * k, c[3] + (to[3] - c[3]) * k];
  }
  return css(c);
}

const r2 = (v) => { 'worklet'; return Math.round(v * 100) / 100; };

/** `[closed, x, y, c1x, c1y, c2x, c2y, x, y, …]` per outline → path data, through a matrix if there is one */
export function pathOf(subs, m) {
  'worklet';
  let d = '';
  for (let k = 0; k < subs.length; k++) {
    const s = subs[k];
    for (let i = 1; i < s.length; i += 2) {
      const x = m ? m[0] * s[i] + m[2] * s[i + 1] + m[4] : s[i], y = m ? m[1] * s[i] + m[3] * s[i + 1] + m[5] : s[i + 1];
      d += `${i === 1 ? 'M' : i % 6 === 3 ? 'C' : ' '}${r2(x)} ${r2(y)}`;
    }
    if (s[0]) d += 'Z';
  }
  return d;
}

function times(a, b) { 'worklet'; return [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]]; }

/** What the pins do to a point of the part they are in: each pulls harder the nearer it is */
function pulled(pins, B, x, y) {
  'worklet';
  const o = [0, 0, 0, 0, 0, 0];
  let all = 0;
  for (let j = 0; j < pins.length; j++) { const dx = x - pins[j][0], dy = y - pins[j][1], w = 1 / Math.pow(dx * dx + dy * dy + 1, 1.5); all += w; for (let k = 0; k < 6; k++) o[k] += w * B[j][k]; }
  for (let k = 0; k < 6; k++) o[k] /= all;
  return o;
}

/** What the bones do to a point, each by its share of it */
function shared(w, B) { 'worklet'; const o = [0, 0, 0, 0, 0, 0]; for (let j = 0; j < w.length; j++) if (w[j]) for (let k = 0; k < 6; k++) o[k] += w[j] * B[j][k]; return o; }
function undo(m) { 'worklet'; const det = m[0] * m[3] - m[1] * m[2]; return Math.abs(det) < 1e-6 ? null : [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det, (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det]; }
function scaleOf(q, P) { 'worklet'; const sq = Math.max(0.05, P[6]); return [((q.s ? q.s[0] : 1) * P[3] * P[4]) / Math.sqrt(sq), (q.s ? q.s[1] : 1) * P[3] * P[5] * sq]; }

/** How far each of a row of bones turns so that the last one's tip is at x, y: every joint after the first bends as much as the next, the one way (1) or the other (-1). Degrees, each on the one before it. */
function reach(V, x, y, side) {
  'worklet';
  const n = V.length, own = V.map((v) => Math.atan2(v[1], v[0])), long = V.map((v) => Math.hypot(v[0], v[1])), far = Math.hypot(x, y);
  let lo = 0, hi = n > 1 ? 6.283185 / n : 0, ex = 0, ey = 0, bend = 0;
  for (let i = 0; i < (n > 1 ? 26 : 1); i++) { bend = (lo + hi) / 2; ex = 0; ey = 0; for (let j = 0; j < n; j++) { ex += long[j] * Math.cos(bend * j); ey += long[j] * Math.sin(bend * j); } if (ex * ex + ey * ey > far * far) lo = bend; else hi = bend; }
  const first = Math.atan2(y, x) - side * Math.atan2(ey, ex);
  return V.map((v, j) => ((j ? side * bend - own[j] + own[j - 1] : first - own[0]) * 180) / Math.PI);
}

function blendShapes(part, w) {
  'worklet';
  const base = part.v[0];
  return base.map((s, k) => s.map((b, i) => { if (!i) return b; let v = b; for (let j = 1; j < part.v.length; j++) v += w[SLOTS + j - 1] * (part.v[j][k][i] - b); return v; }));
}

/** Its outline now: between the shapes it can be, and pulled about by its pins */
function outlineOf(q, P, B) {
  'worklet';
  const subs = q.v.length > 1 ? blendShapes(q, P) : q.v[0];
  // a handle goes with the point it belongs to, and leans the way the shares are changing there: both by the same rule, so a smooth line stays smooth
  if (q.skin) return subs.map((s, k) => {
    const o = [s[0]];
    let m = null, at = -1, x = 0, y = 0, gx = 0, gy = 0;
    for (let i = 1; i < s.length; i += 2) {
      const n = Math.round((i - 1) / 6), e = 1 + n * 6;
      if (n !== at) { at = n; x = s[e]; y = s[e + 1]; m = shared(q.sw[k][n], B); const g = shared(q.sg[k][n], B); gx = g[0] * x + g[2] * y + g[4]; gy = g[1] * x + g[3] * y + g[5]; }
      const l = (i < e ? -1 : 1) * Math.hypot(s[i] - x, s[i + 1] - y);
      o.push(m[0] * s[i] + m[2] * s[i + 1] + m[4] + l * gx, m[1] * s[i] + m[3] * s[i + 1] + m[5] + l * gy);
    }
    return o;
  });
  if (!q.pins) return subs;
  return subs.map((s) => { const o = [s[0]]; for (let i = 1; i < s.length; i += 2) { const m = pulled(q.pins, B, s[i], s[i + 1]); o.push(m[0] * s[i] + m[2] * s[i + 1] + m[4], m[1] * s[i] + m[3] * s[i + 1] + m[5]); } return o; });
}

/** A hose: from 0,0 to x,y, always `length` long, so it bows out when the two ends are close. `elbow` 0 bows evenly, 1 turns at the middle. */
function hose(x, y, length, side, elbow) {
  'worklet';
  const c = Math.hypot(x, y) || 0.001, e = 0.18 + 0.3 * (elbow || 0);
  // an arm: the elbow is out while it hangs, and down once the hand is up. On the way it comes past straight, as one does towards you
  if (Math.abs(side) > 1) { const s = side / 2; side = s * Math.max(-1, Math.min(1, (2.5 * (y + s * x)) / c)); }
  let lo = 0, hi = length, h = 0;
  const nx = (-y / c) * side, ny = (x / c) * side;
  if (c < length) {
    for (let i = 0; i < 11; i++) {
      h = (lo + hi) / 2;
      let l = 0, px = 0, py = 0;
      for (let j = 1; j <= 8; j++) { const t = j / 8, u = 1 - t, b1 = 3 * u * u * t, b2 = 3 * u * t * t, qx = (b1 * e + b2 * (1 - e) + t * t * t) * c, qy = (b1 + b2) * h; l += Math.hypot(qx - px, qy - py); px = qx; py = qy; }
      if (l < length) lo = h; else hi = h;
    }
  }
  return [[0, 0, 0, x * e + nx * h, y * e + ny * h, x * (1 - e) + nx * h, y * (1 - e) + ny * h, x, y]];
}
/** A hose with flesh on it: `a` thick where it starts, `b` where it ends, and round at both. In 2N + 4 pieces. */
export function limb(c, a, b, N) {
  'worklet';
  const P = [], Q = [], T = [], U = [], V = [], pt = (t, k) => { const u = 1 - t; return u * u * u * c[k] + 3 * u * u * t * c[k + 2] + 3 * u * t * t * c[k + 4] + t * t * t * c[k + 6]; };
  for (let i = 0; i <= N; i++) {
    const t = i / N, u = 1 - t, g = (k) => u * u * (c[k + 2] - c[k]) + 2 * u * t * (c[k + 4] - c[k + 2]) + t * t * (c[k + 6] - c[k + 4]), dx = g(1), dy = g(2), l = Math.hypot(dx, dy) || 1, r = (a + (b - a) * t) / 2, x = pt(t, 1), y = pt(t, 2);
    // each side leans in as it gets thinner
    const d = (b - a) / 6 / Math.max(l, 8), w = Math.hypot(1, d); U.push([(dx + dy * d) / l / w, (dy - dx * d) / l / w]); V.push([(dx - dy * d) / l / w, (dy + dx * d) / l / w]);
    T.push([dx / l, dy / l]); P.push([x + (dy / l) * r, y - (dx / l) * r]); Q.push([x - (dy / l) * r, y + (dx / l) * r]);
  }
  const o = [1, P[0][0], P[0][1]], k = 0.5523;
  // along one side, the end, back along the other, and the start
  const run = (S, T, i, j, s) => { const l = Math.max(0, ((S[j][0] - S[i][0]) * T[i][0] + (S[j][1] - S[i][1]) * T[i][1]) * s) / 3, m = Math.max(0, ((S[j][0] - S[i][0]) * T[j][0] + (S[j][1] - S[i][1]) * T[j][1]) * s) / 3; o.push(S[i][0] + T[i][0] * l * s, S[i][1] + T[i][1] * l * s, S[j][0] - T[j][0] * m * s, S[j][1] - T[j][1] * m * s, S[j][0], S[j][1]); };
  const cap = (A, B, t, r) => { const nx = (A[0] - B[0]) / 2, ny = (A[1] - B[1]) / 2, mx = (A[0] + B[0]) / 2 + t[0] * r, my = (A[1] + B[1]) / 2 + t[1] * r; o.push(A[0] + t[0] * r * k, A[1] + t[1] * r * k, mx + nx * k, my + ny * k, mx, my, mx - nx * k, my - ny * k, B[0] + t[0] * r * k, B[1] + t[1] * r * k, B[0], B[1]); };
  for (let i = 0; i < N; i++) run(P, U, i, i + 1, 1);
  cap(P[N], Q[N], T[N], b / 2);
  for (let i = N; i > 0; i--) run(Q, V, i, i - 1, -1);
  cap(Q[0], P[0], [-T[0][0], -T[0][1]], a / 2);
  return [o];
}

// ---------------------------------------------------------------------------

/** Sets an input — a number, true/false, one of its names, or [x, y]. A trigger fires. False if there is no such input. */
export function set(d, st, name, value, now) {
  'worklet';
  if (Array.isArray(value)) { const a = set(d, st, `${name}.x`, value[0], now); return set(d, st, `${name}.y`, value[1], now) && a; }
  for (let i = 0; i < d.in.length; i++) {
    const q = d.in[i];
    if (q.n !== name) continue;
    // a state it was put in by hand lasts until something is asked of it; looking about is not asking
    if (i > 3 && !now) for (let j = 0; j < st.L.length; j++) st.L[j].hold = false;
    if (q.t === 't') { if (value !== false) st.fired[i] = 1; return true; }
    const v = q.t === 'c' && typeof value === 'string' ? q.o.indexOf(value) : Number(value);
    if (!(v === v) || (q.t === 'c' && v < 0)) return false;
    st.raw[i] = Math.min(q.b, Math.max(q.a, v));
    if (now) { st.inp[i] = st.raw[i]; st.vel[i] = 0; }
    return true;
  }
  return false;
}

/** Another colour for one of the palette's names, while it runs. */
export function recolor(d, st, name, color) { 'worklet'; if (!(name in d.names)) return false; st.cols[d.names[name]] = rgba(color); return true; }

function holds(st, tests, since, done) {
  'worklet';
  for (let i = 0; i < tests.length; i++) {
    const [q, op, v] = tests[i];
    if (op === 6) { if (!st.fired[q]) return false; continue; }
    if (q === -1) { if (!done) return false; continue; }
    const x = q === -2 ? since : q < 4 ? st.now[q] : st.raw[q];
    if (!(op === 0 ? x === v : op === 1 ? x !== v : op === 2 ? x > v : op === 3 ? x < v : op === 4 ? x >= v : x <= v)) return false;
  }
  return true;
}

/** Everything one state says at a moment, as one number per channel. */
function stateValues(d, state, t) {
  'worklet';
  const out = d.ch.map((c) => (mul(c[1]) ? 1 : 0)), said = [];
  const add = (c, v) => {
    const [i, s] = d.ch[c];
    // opacity is kept as the difference from how the part was drawn. The first to say it says it; one more is that much of it
    if (s === 7 && i >= 0) { const own = d.parts[i].o === undefined ? 1 : d.parts[i].o; out[c] = said[c] ? (out[c] + own) * (v + own) - own : v; said[c] = true; } else if (mul(s)) out[c] *= v; else out[c] += v;
  };
  for (let i = 0; i < state.p.length; i++) { const pose = d.poses[state.p[i]]; for (let j = 0; j < pose.length; j += 2) add(pose[j], pose[j + 1]); }
  for (let i = 0; i < state.c.length; i++) {
    const clip = d.clips[state.c[i]], at = clip.loop ? t % clip.ms : Math.min(t, clip.ms);
    for (let j = 0; j < clip.k.length; j++) {
      const [c, keys] = clip.k[j];
      let a = 0;
      while (a + 1 < keys.length && keys[a + 1][0] <= at) a++;
      const k = keys[a], n = keys[a + 1];
      add(c, n && at >= k[0] ? k[1] + (n[1] - k[1]) * ease(n[2], (at - k[0]) / (n[0] - k[0] || 1)) : k[1]);
    }
  }
  return out;
}

function enter(d, st, i, to, mix) {
  'worklet';
  const l = st.L[i], s = d.layers[i].states[to], m = mix || s.mix || [220, null];
  // some parts may take their own time over it: [ms, ease, after] by channel
  l.own = m[3] || null; l.wait = m[2] || 0; l.end = m[0] + l.wait;
  if (l.own) for (const c in l.own) l.end = Math.max(l.end, l.own[c][0] + l.own[c][2]);
  // what a clip carried off stays there while it fades: a z does not slide back down. Unless the next state plays it on
  const was = d.layers[i].states[l.s], next = stateValues(d, s, 0), gone = {}; l.stay = {};
  for (let pass = 0; pass < 3; pass++) for (let a = 0, list = pass ? was.c : []; a < list.length; a++) for (let b = 0, k = d.clips[list[a]].k; b < k.length; b++) {
    const c = k[b][0], q = d.ch[c][0], o = d.ch[c][1];
    if (pass === 1 && q >= 0 && o === 7 && (d.parts[q].o === undefined ? 1 : d.parts[q].o) + next[c] <= 0.001 && !s.c.some((x) => d.clips[x].k.some((y) => y[0] === c))) gone[q] = true;
    if (pass === 2 && gone[q] && o < 7) l.stay[c] = true;
  }
  l.from = l.end > 0 ? l.vals : null; l.mix = m[0]; l.ease = m[1]; l.s = to; l.at = st.t;
  st.events.push(['state', d.layers[i].n, s.n]);
  if (s.emit) st.events.push(['emit', s.emit]);
}

/** Puts every layer that has a state by this name in it. */
export function go(d, st, name, mix) { 'worklet'; let ok = false; for (let i = 0; i < d.layers.length; i++) for (let j = 0; j < d.layers[i].states.length; j++) if (d.layers[i].states[j].n === name) { enter(d, st, i, j, mix); st.L[i].hold = true; ok = true; } return ok; }

/** A point on a spring, moved on in small even steps so 60 and 120 fps look the same. [x, y, vx, vy, was x, was y] */
function follow(s, x, y, k, c, dt) {
  'worklet';
  const n = Math.max(1, Math.ceil(dt / 8.34)), h = dt / 1000 / n;
  for (let i = 1; i <= n; i++) {
    const tx = s[4] + ((x - s[4]) * i) / n, ty = s[5] + ((y - s[5]) * i) / n;
    s[2] += (k * (tx - s[0]) - c * s[2]) * h; s[3] += (k * (ty - s[1]) - c * s[3]) * h;
    s[0] += s[2] * h; s[1] += s[3] * h;
  }
  s[4] = x; s[5] = y;
  return s;
}

/** The layers under each part, back to front, by the z they have now */
function arrange(d, st, nodes, order) {
  'worklet';
  const z = (n) => d.parts[n[0]].z[0] + st.P[n[0]][12];
  return nodes.slice().sort((a, b) => z(a) - z(b) || d.parts[a[0]].z[1] - d.parts[b[0]].z[1]).map((n) => { const kids = n[1].concat(n[2]), back = arrange(d, st, kids.filter((k) => z(k) < 0), order); order.push(n[0]); return [n[0], back, arrange(d, st, kids.filter((k) => z(k) >= 0), order)]; });
}

/** How much of what is drawn over a part shows: a gradient it is turning into */
export function turned(d, st, i, k) { 'worklet'; const q = d.parts[i], x = q.ov[k], nv = q.v ? q.v.length - 1 : 0; return Math.min(1, Math.max(0, st.P[i][SLOTS + nv + (x[1] && q.f ? q.f.length - 1 : 0) + x[0] - 1])); }

export function tick(d, st, dt) {
  'worklet';
  dt = Math.min(100, Math.max(0, dt)); st.t += dt;
  // inputs glide to where they were set
  for (let i = 0; i < d.in.length; i++) {
    const q = d.in[i];
    if (q.t === 't') continue;
    const n = Math.max(1, Math.ceil(dt / 8.34)), h = dt / 1000 / n, lazy = i < 2 && st.ptr.smooth >= 0 ? 30 * Math.pow(0.15, st.ptr.smooth) : 0, k = lazy ? lazy * lazy : q.k[0], c = lazy ? 1.52 * lazy : q.k[1];
    for (let j = 0; j < n; j++) { st.vel[i] += (k * (st.raw[i] - st.inp[i]) - c * st.vel[i]) * h; st.inp[i] += st.vel[i] * h; }
  }
  // blinking
  if (d.blink) {
    const b = d.blink, rand = () => { st.seed = (st.seed * 16807) % 2147483647; return st.seed / 2147483647; };
    if (st.blinkT < 0) { st.blinkIn -= dt; if (st.blinkIn <= 0) st.blinkT = 0; } else st.blinkT += dt;
    if (st.blinkT >= b.close + b.open + 30) { st.blinkT = -1; st.blinkIn = rand() < b.double ? 90 : (b.every[0] + (b.every[1] - b.every[0]) * rand()) * 1000; }
    st.blink = st.blinkT < 0 ? 0 : st.blinkT < b.close ? ease('out', st.blinkT / b.close) : 1 - ease('io', (st.blinkT - b.close - 30) / b.open);
  }
  const bi = d.blinkIn; if (bi >= 0) st.inp[bi] = st.raw[bi] = st.blink;
  // the state machine
  for (let i = 0; i < d.layers.length; i++) {
    const l = st.L[i], layer = d.layers[i], s = layer.states[l.s], since = st.t - l.at, done = since >= s.ms;
    if (dt > 0) {
      let moved = false;
      if (!l.hold) for (let j = 0; j < layer.moves.length && !moved; j++) { const m = layer.moves[j]; if ((m.f ? m.f.indexOf(l.s) >= 0 : m.to !== l.s || m.w.some((x) => x[1] === 6)) && holds(st, m.w, since, done)) { enter(d, st, i, m.to, m.mix); moved = true; } }
      if (!moved && s.then >= 0 && (s.for ? since >= s.for : done)) enter(d, st, i, s.then, null);
    }
    const now = stateValues(d, layer.states[l.s], st.t - l.at);
    if (l.from) {
      const far = st.t - l.at;
      if (far >= l.end) l.from = null;
      else {
        const e = ease(l.ease, l.mix ? (far - l.wait) / l.mix : far >= l.wait ? 1 : 0);
        for (let c = 0; c < now.length; c++) {
          if (l.stay[c]) { now[c] = l.from[c]; continue; }
          const o = l.own && l.own[c];
          let k = o ? ease(o[1], o[0] ? (far - o[2]) / o[0] : far >= o[2] ? 1 : 0) : e;
          // an eye closes as in a blink: its colour comes last, and goes first when it opens
          if (st.lid[c]) k = Math.abs(now[c]) > Math.abs(l.from[c]) ? k * k * k : 1 - (1 - k) * (1 - k) * (1 - k);
          now[c] = l.from[c] + (now[c] - l.from[c]) * k;
        }
      }
    }
    l.vals = now;
  }
  // a tick of no time takes no turn, so a tap waits for the next
  if (dt > 0) for (let i = 0; i < st.fired.length; i++) st.fired[i] = 0;

  // each part's own values: the states, then its rules
  for (let i = 0; i < d.parts.length; i++) { const P = st.P[i], q = d.parts[i]; for (let s = 0; s < SLOTS + q.w; s++) P[s] = mul(s) ? 1 : 0; }
  for (let i = 0; i < 4; i++) st.now[i] = st.inp[i];
  // a clip can look about and turn it too: that comes on top of what the pointer does
  for (let c = 0; c < d.ch.length; c++) { const [i, s] = d.ch[c]; for (let l = 0; l < st.L.length; l++) { const v = st.L[l].vals[c]; if (i < 0) st.now[-1 - s] += v; else if (mul(s)) st.P[i][s] *= v; else st.P[i][s] += v; } }
  const now = st.now, lx = now[0], ly = now[1], tx = now[2] * 1.5708, ty = now[3] * 1.5708, sinX = Math.sin(tx), sinY = Math.sin(ty);
  // the eyes go first and the head comes after them
  const late = st.late || (st.late = [lx, ly, 0, 0, lx, ly]); follow(late, lx, ly, 110, 17.5, dt);
  for (let i = 0; i < d.parts.length; i++) {
    const q = d.parts[i], P = st.P[i], add = (s, v) => { if (mul(s)) P[s] *= v; else P[s] += v; };
    if (q.move) for (let j = 0; j < q.move.length; j++) { const [s, amp, hz, ph] = q.move[j], v = amp * Math.sin(6.28319 * ((st.t / 1000) * hz + ph)); add(s, mul(s) ? 1 + v : v); }
    if (q.drive) for (let j = 0; j < q.drive.length; j++) { const [n, s, vals] = q.drive[j], a = d.in[n], u = Math.min(1, Math.max(0, ((n < 2 && q.late ? late[n] : n < 4 ? now[n] : st.inp[n]) - a.a) / (a.b - a.a || 1))) * (vals.length - 1), k = Math.min(vals.length - 2, Math.floor(u)); add(s, vals[k] + (vals[k + 1] - vals[k]) * (u - k)); }
    if (q.look) { const x = q.late ? late[0] : lx, y = q.late ? late[1] : ly; P[0] += x * q.look[0]; P[1] += y * q.look[1]; P[2] += x * (q.look[2] || 0); }
    // a blink that is a shape or a colour takes what the pose has left of it: an eye that is shut already stays as it is. The colour comes last
    if (q.blink) for (let j = 0; j < q.blink.length; j += 2) { const s = q.blink[j], nv = q.v ? q.v.length - 1 : 0, a = s < SLOTS + nv ? SLOTS : SLOTS + nv, z = s < SLOTS + nv ? SLOTS + nv : SLOTS + q.w; let b = st.blink * P[10]; if (s >= SLOTS) { let on = 0; for (let k = a; k < z; k++) on += P[k]; b *= Math.min(1, Math.max(0, 1 - on)); if (j) b = b * b * b; } add(s, mul(s) ? 1 + (q.blink[j + 1] - 1) * b : q.blink[j + 1] * b); }
    if (q.limit) for (let j = 0; j < q.limit.length; j++) { const [s, a, b] = q.limit[j]; P[s] = Math.min(b, Math.max(a, P[s])); }
    if (st.drag && st.drag.p === i || st.grab[i]) {
      const g = st.grab[i] || (st.grab[i] = [0, 0, 0, 0, 0, 0]), on = st.drag && st.drag.p === i, far = on ? Math.hypot(st.drag.x, st.drag.y) || 1 : 1, k = on ? (q.grab * (1 - Math.exp(-far / q.grab))) / far : 0;
      follow(g, on ? st.drag.x * k : 0, on ? st.drag.y * k : 0, on ? 500 : 220, on ? 34 : 11, dt);
      P[0] += g[0]; P[1] += g[1];
    }
  }
  // then where that puts it
  for (let i = 0; i < d.parts.length; i++) {
    const q = d.parts[i], P = st.P[i];
    if (q.copy) for (let j = 0; j < q.copy.length; j++) { const [n, s, k] = q.copy[j], v = st.P[n][s]; if (s === 2) continue; if (mul(s)) P[s] *= 1 + (v - 1) * k; else P[s] += v * k; }
    // where it is: its joint on the part it hangs from, turned and scaled about its own pivot
    let M = q.p < 0 ? [Math.cos(tx), 0, 0, Math.cos(ty), d.w / 2, d.h / 2] : st.m[q.p];
    // a pin held to another part goes with that; anything else on a part with pins goes with the skin under it
    if (q.on) M = times(st.m[q.on[0]], q.on.slice(1)); else if (!q.pin && q.p >= 0 && d.parts[q.p].pins) M = times(M, pulled(d.parts[q.p].pins, st.B[q.p], q.at[0], q.at[1])); else if (q.held) M = times(M, shared(q.held, st.B[q.p]));
    const pv = q.pv || [0, 0], ax = q.at[0] + P[0] + pv[0], ay = q.at[1] + P[1] + pv[1];
    let ex = M[0] * ax + M[2] * ay + M[4] + (q.lift || 0) * sinX, ey = M[1] * ax + M[3] * ay + M[5] + (q.lift || 0) * sinY;
    let rot = (q.rot || 0) + P[2];
    if (q.lag) {
      const s = st.spr[i] || (st.spr[i] = [ex, ey, 0, 0, ex, ey]), max = q.lag[2] || 1e9;
      follow(s, ex, ey, q.lag[0], q.lag[1], dt);
      const ox = s[0] - ex, oy = s[1] - ey, far = Math.hypot(ox, oy), k = far > max ? max / far : 1;
      ex += ox * k; ey += oy * k;
    }
    if (q.aim) {
      const T = st.m[q.aim[0]], hx = T[4] - ex, hy = T[5] - ey, ux = M[0] * q.tip[0] + M[2] * q.tip[1], uy = M[1] * q.tip[0] + M[3] * q.tip[1];
      rot += ((Math.atan2(ux * hy - uy * hx, ux * hx + uy * hy) * 180) / Math.PI) * q.aim[1];
    }
    if (q.copy) for (let j = 0; j < q.copy.length; j++) if (q.copy[j][1] === 2) rot += st.R[q.copy[j][0]] * q.copy[j][2];
    let wide = 1, tall = 1;
    if (q.ik) {
      // the bones of a limb, from this one on, as long as they are now. ponytail: one that is stretched only along or only across, and bent, is a little off its hand
      const V = [], was = [], T = st.m[q.ik[0]], wx = T[0] * q.ik[1] + T[2] * q.ik[2] + T[4] - ex, wy = T[1] * q.ik[1] + T[3] * q.ik[2] + T[5] - ey, det = M[0] * M[3] - M[1] * M[2] || 1e-6, end = q.chain[q.chain.length - 1][0], hold = Math.min(1, Math.max(0, (d.parts[end].mix === undefined ? 1 : d.parts[end].mix) + st.P[end][13]));
      let cx = 1, cy = 1, all = 0;
      for (let j = 0; j < q.chain.length; j++) { const n = q.chain[j], k = scaleOf(d.parts[n[0]], st.P[n[0]]); cx *= k[0]; cy *= k[1]; V.push([n[1] * cx, n[2] * cy]); all += Math.hypot(n[1] * cx, n[2] * cy); was.push(j ? (d.parts[n[0]].rot || 0) + st.P[n[0]][2] : rot); }
      let vx = (M[3] * wx - M[2] * wy) / det, vy = (M[0] * wy - M[1] * wx) / det;
      const far = Math.hypot(vx, vy) || 1e-3;
      if (q.ik[5] && far > all) { const k = 1 + (far / all - 1) * hold; if (Math.abs(q.chain[0][1]) >= Math.abs(q.chain[0][2])) wide = k; else tall = k; } else if (q.ik[4] && far > all - q.ik[4]) { const k = (all - q.ik[4] * Math.exp(-(far - all + q.ik[4]) / q.ik[4])) / far; vx *= k; vy *= k; }
      const to = reach(V, vx, vy, q.ik[3]);
      for (let j = 0; j < to.length; j++) { const by = to[j] - was[j], r = was[j] + (by - 360 * Math.round(by / 360)) * hold; if (j) st.bend[q.chain[j][0]] = r; else rot = r; }
    } else if (st.bend[i] !== null) rot = st.bend[i];
    st.R[i] = rot - (q.rot || 0);
    if (q.swing) {
      // the far end trails on a spring; the turn is whatever gets there
      const a0 = (rot * Math.PI) / 180, c0 = Math.cos(a0), s0 = Math.sin(a0), vx = q.tip[0] * c0 - q.tip[1] * s0, vy = q.tip[0] * s0 + q.tip[1] * c0;
      const ux = M[0] * vx + M[2] * vy, uy = M[1] * vx + M[3] * vy, s = st.tip[i] || (st.tip[i] = [ex + ux, ey + uy, 0, 0, ex + ux, ey + uy]);
      follow(s, ex + ux, ey + uy, q.swing[0], q.swing[1], dt);
      // left behind past its own joint it would turn over in one frame, so there it only comes straight
      const hx = s[0] - ex, hy = s[1] - ey, max = q.swing[2] || 60, a = ((Math.atan2(ux * hy - uy * hx, Math.max(Math.abs(ux * hx + uy * hy), 0.1 * (ux * ux + uy * uy))) * 180) / Math.PI) * (q.swing[3] || 1) * (M[0] * M[3] - M[1] * M[2] < 0 ? -1 : 1);
      rot += max * Math.tanh(a / max);
    }
    const size = scaleOf(q, P), sx = size[0] * wide, sy = size[1] * tall, r = (rot * Math.PI) / 180, co = Math.cos(r), si = Math.sin(r);
    const a = (M[0] * co + M[2] * si) * sx, b = (M[1] * co + M[3] * si) * sx, c = (-M[0] * si + M[2] * co) * sy, e = (-M[1] * si + M[3] * co) * sy;
    st.m[i] = [a, b, c, e, ex - a * pv[0] - c * pv[1], ey - b * pv[0] - e * pv[1]];
    if (q.pin) {
      const back = undo(st.m[q.p]);
      st.B[q.p][q.pin[0]] = back ? times(times(back, st.m[i]), q.pin.slice(1)) : [1, 0, 0, 1, 0, 0];
    }
    if (q.skin) { const back = undo(st.m[i]); for (let j = 0; j < q.skin.length; j++) st.B[i][j] = back ? times(times(back, st.m[q.skin[j][0]]), q.skin[j].slice(1)) : [1, 0, 0, 1, 0, 0]; }
    st.o[i] = q.show && !holds(st, [q.show], 0, false) ? 0 : Math.min(1, Math.max(0, (q.o === undefined ? 1 : q.o) + P[7]));
    st.a[i] = st.o[i] * (q.p < 0 ? 1 : st.a[q.p]);
  }
  // what is in front of what, when that changes
  if (d.zs) {
    const key = st.P.map((P) => r2(P[12])).join();
    if (key !== st.zkey) { st.zkey = key; st.order = []; st.tree = arrange(d, st, d.tree, st.order); }
  }
  // outlines and colours
  for (let i = 0; i < d.parts.length; i++) {
    const q = d.parts[i], P = st.P[i];
    if (q.hose) {
      const T = st.m[q.hose[0]], m = st.m[i], wx = T[0] * q.hose[1] + T[2] * q.hose[2] + T[4] - m[4], wy = T[1] * q.hose[1] + T[3] * q.hose[2] + T[5] - m[5], det = m[0] * m[3] - m[1] * m[2] || 1e-6;
      const h = hose((m[3] * wx - m[2] * wy) / det, (m[0] * wy - m[1] * wx) / det, q.hose[3], q.hose[4], q.hose[7]);
      st.d[i] = pathOf(q.hose[5] ? limb(h[0], q.hose[5], q.hose[6], 8) : h);
    } else if (q.v) {
      let key = '';
      for (let j = 1; j < q.v.length; j++) key += `${r2(P[SLOTS + j - 1] * 10)},`;
      for (let j = 0; j < st.B[i].length; j++) for (let k = 0; k < 6; k++) key += `${Math.round(st.B[i][j][k] * (k < 4 ? 1000 : 20))},`;
      if (st.keys[i] !== key) {
        const subs = outlineOf(q, P, st.B[i]); st.keys[i] = key; st.d[i] = pathOf(subs);
        // bent out of the box it was drawn in, so where it can be pressed goes with it
        if (st.B[i].length) { let a = 1e9, b = 1e9, c = -1e9, e = -1e9; for (let k = 0; k < subs.length; k++) for (let j = 1; j < subs[k].length; j += 6) { a = Math.min(a, subs[k][j]); c = Math.max(c, subs[k][j]); b = Math.min(b, subs[k][j + 1]); e = Math.max(e, subs[k][j + 1]); } st.box[i] = [a, b, c, e]; }
      }
    }
    const nv = q.v ? q.v.length - 1 : 0;
    if (q.f && (st.fresh || q.f.length > 1 || dt === 0)) st.f[i] = paint(st, q.f, P, SLOTS + nv);
    if (q.l && (st.fresh || q.l.length > 1 || dt === 0)) st.l[i] = paint(st, q.l, P, SLOTS + nv + (q.f ? q.f.length - 1 : 0));
    if (q.dash || q.trim) {
      const len = q.len, on = Math.min(1, Math.max(0, P[9])) * len, p = q.dash;
      if (P[9] >= 0.999 || !q.trim) st.k[i] = p ? [p, -P[8]] : null;
      else if (!p) st.k[i] = [[r2(on), r2(len + 9)], 0];
      else { const list = []; let at = 0, j = 0; while (at < on) { const l = Math.min(p[j % p.length], on - at); list.push(r2(l)); at += l; j++; } if (j % 2 === 0) list.push(0); list.push(r2(len * 2)); st.k[i] = [list, 0]; }
    }
  }
  st.fresh = false;
  return st;
}

/** Runs on without being seen, to where whatever is happening has ended: how it looks to someone who asked for less motion. */
export function settle(d, st) {
  'worklet';
  const busy = (l, i) => {
    const layer = d.layers[i];
    return l.from || layer.states[l.s].then >= 0 || layer.moves.some((m) => (!m.f || m.f.indexOf(l.s) >= 0) && m.to !== l.s && m.w.every((w) => w[0] < 0));
  };
  for (let t = 0; t < 12000 && (t < 800 || st.L.some(busy)); t += 33) tick(d, st, 33);
  // always at the same moment of its loops, eyes open: one state is one picture, however often it is asked for
  const t = st.t, was = st.L.map((l) => [l.at, l.hold]), next = st.blinkIn;
  st.blinkT = -1; st.blinkIn = 1e9;
  for (let n = 0; n < 60; n++) { st.t = 12000 - 33; for (const l of st.L) { l.at = 0; l.hold = true; } tick(d, st, 33); }
  st.t = t; st.blinkIn = Math.max(next, 500);
  for (let i = 0; i < was.length; i++) { st.L[i].at = was[i][0]; st.L[i].hold = was[i][1]; }
}

export function start(d, opts) {
  'worklet';
  const st = {
    t: 0, seed: (opts && opts.seed) || 1, inp: [], now: [], raw: [], vel: [], fired: [], events: [], cols: d.cols.map(rgba), drag: null,
    ptr: { follow: true, touch: true, sensitivity: 1, amount: 1, near: 0, ...d.ptr }, tree: d.tree, order: d.order, zkey: '', blinkIn: 0, blink: 0, blinkT: -1, L: [], lid: d.ch.map((c) => c[0] >= 0 && !!d.parts[c[0]].blink && (c[1] === 7 || c[1] >= SLOTS + (d.parts[c[0]].v ? d.parts[c[0]].v.length - 1 : 0))), P: [], spr: [], tip: [], bend: [], grab: [], m: [], o: [], a: [], d: [], f: [], l: [], k: [], B: [], R: [], box: [], keys: {}, fresh: true,
  };
  for (let i = 0; i < d.in.length; i++) { st.inp.push(d.in[i].v); if (i < 4) st.now.push(d.in[i].v); st.raw.push(d.in[i].v); st.vel.push(0); st.fired.push(0); }
  for (let i = 0; i < d.layers.length; i++) st.L.push({ s: 0, hold: false, at: 0, from: null, mix: 0, ease: null, vals: null, stay: {} });
  for (let i = 0; i < d.parts.length; i++) { st.P.push([]); st.spr.push(null); st.tip.push(null); st.bend.push(null); st.grab.push(null); st.m.push([1, 0, 0, 1, 0, 0]); st.o.push(1); st.a.push(1); st.d.push(d.parts[i].d || ''); st.f.push(null); st.l.push(null); st.k.push(null); st.R.push(0); st.box.push(null); st.B.push((d.parts[i].pins || d.parts[i].skin || []).map(() => [1, 0, 0, 1, 0, 0])); }
  st.blinkIn = d.blink ? d.blink.every[0] * 1000 * 0.6 : 1e9;
  if (opts && opts.state) for (let i = 0; i < d.layers.length; i++) for (let j = 0; j < d.layers[i].states.length; j++) if (d.layers[i].states[j].n === opts.state) { st.L[i].s = j; st.L[i].hold = true; }
  if (opts && opts.inputs) for (const k in opts.inputs) set(d, st, k, opts.inputs[k], true);
  tick(d, st, 0);
  return st;
}

/** Changes how it minds the pointer: all of it on or off, or some of { follow, touch, sensitivity, amount, smooth, near }. */
export function pointer(d, st, how) {
  'worklet';
  st.ptr = { ...st.ptr, ...(typeof how === 'boolean' ? { follow: how, touch: how } : how) };
  if (!st.ptr.follow) set(d, st, 'look', [0, 0]);
  if (!st.ptr.touch) st.drag = null;
}

/** Looks at a pointer dx, dy from the middle of its picture, seen from its eyes. Most of the turn is near it; at `far` it is nine tenths of the way. Same unit as w, how wide it is. */
export function point(d, st, dx, dy, w, far) {
  'worklet';
  const p = st.ptr;
  if (!p.follow) return;
  let x = 0, y = 0, n = 0;
  for (let i = 0; i < d.parts.length; i++) if (d.parts[i].blink) { x += st.m[i][4] - d.w / 2; y += st.m[i][5] - d.h / 2; n++; }
  if (n) { dx -= (x / n) * (w / d.w); dy -= (y / n) * (w / d.w); }
  const l = Math.hypot(dx, dy), k = p.amount / Math.hypot(l, (far * 0.45) / p.sensitivity);
  if (p.near && l > p.near * w) set(d, st, 'look', [0, 0]); else set(d, st, 'look', [dx * k, dy * k]);
}

/** The top part under a point that can be tapped or dragged, or -1. ponytail: by its box; by its outline if near misses ever matter. */
export function hit(d, st, x, y, key) {
  'worklet';
  for (let n = st.order.length - 1; n >= 0; n--) {
    const i = st.order[n], b = st.box[i] || d.parts[i].box, m = st.m[i], det = m[0] * m[3] - m[1] * m[2];
    if (!b || !st.o[i] || Math.abs(det) < 1e-6) continue;
    const wx = x - m[4], wy = y - m[5], px = (m[3] * wx - m[2] * wy) / det, py = (m[0] * wy - m[1] * wx) / det, pad = 4;
    if (px < b[0] - pad || px > b[2] + pad || py < b[1] - pad || py > b[3] + pad) continue;
    for (let j = i; j >= 0; j = d.parts[j].p) if (d.parts[j][key] !== undefined) return j;
  }
  return -1;
}

function r4(v) { 'worklet'; return Math.round(v * 1e4) / 1e4; }
export function matrix(m) { 'worklet'; return `matrix(${r4(m[0])} ${r4(m[1])} ${r4(m[2])} ${r4(m[3])} ${r2(m[4])} ${r2(m[5])})`; }

/** What a `cut` shows: everywhere but that part's outline. */
export function outside(d, st, i) { 'worklet'; const q = d.parts[i], m = st.m[i], subs = q.v ? outlineOf(q, st.P[i], st.B[i]) : q.c || []; return `M-9999 -9999H9999V9999H-9999Z${pathOf(subs, m)}`; }

// ---------------------------------------------------------------------------
// drawing. `data-p` is the part, `data-r` what this element is to it — the web player finds them by it

const num = (v) => { 'worklet'; return String(Math.round(v * 1000) / 1000); };

export function markup(d, st, o) {
  const id = (o && o.id) || 'p', out = [], url = (c) => (c && c.startsWith('url(#') ? `url(#${id}-${c.slice(5)}` : c), defs = [];
  d.cols.forEach((c, i) => {
    if (typeof c === 'string' || c.none) return;
    const stops = c.s.map((s, j) => { const q = rgba(s); return `<stop offset="${num(j / Math.max(1, c.s.length - 1))}" stop-color="${css([q[0], q[1], q[2], 1])}"${q[3] < 1 ? ` stop-opacity="${num(q[3])}"` : ''}/>`; }).join('');
    const a = ((c.a || 0) * Math.PI) / 180, x = Math.sin(a) / 2, y = -Math.cos(a) / 2;
    defs.push(c.a === undefined ? `<radialGradient id="${id}-${i}">${stops}</radialGradient>` : `<linearGradient id="${id}-${i}" x1="${num(0.5 - x)}" y1="${num(0.5 - y)}" x2="${num(0.5 + x)}" y2="${num(0.5 + y)}">${stops}</linearGradient>`);
  });
  const clipOf = (i) => { const q = d.parts[i]; return `${q.mask >= 0 ? ` clip-path="url(#${id}-m${q.mask})"` : ''}`; };
  for (const i of d.masks) defs.push(`<clipPath id="${id}-m${i}"${clipOf(i)}><path data-p="${i}" data-r="m" d="${st.d[i]}" transform="${matrix(st.m[i])}"/></clipPath>`);
  for (const i of d.cuts) defs.push(`<clipPath id="${id}-c${i}"><path data-p="${i}" data-r="c" clip-rule="evenodd" d="${outside(d, st, i)}"/></clipPath>`);
  const shape = (i, extra, r, by) => {
    const q = d.parts[i], w = (q.lw || 0) + (extra ? extra[0] * 2 * st.P[by][11] : 0);
    const dash = !extra && st.k[i] ? ` stroke-dasharray="${st.k[i][0].join(' ')}" stroke-dashoffset="${num(st.k[i][1])}"` : '';
    return `<path data-p="${i}" data-r="${r}"${extra ? ` data-o="${by}" data-w="${num(extra[0])}"${st.P[by][11] < 0.01 ? ' display="none"' : ''}` : ''} d="${st.d[i]}" transform="${matrix(st.m[i])}" fill="${extra ? (q.f ? extra[1] : 'none') : url(st.f[i]) || 'none'}"${w ? ` stroke="${extra ? extra[1] : url(st.l[i])}" stroke-width="${num(w)}" stroke-linecap="${q.cap || 'round'}" stroke-linejoin="round"${dash}` : ''}${extra && st.a[i] < 1 ? ` opacity="${num(st.a[i])}"` : ''}/>`;
  };
  const drawn = (i) => d.parts[i].d !== undefined || d.parts[i].v || d.parts[i].hose;
  // what it is turning into, where colours cannot be mixed: drawn over it, as much as it is that already
  const overs = (i) => (d.parts[i].ov || []).map((x, k) => { const q = d.parts[i], c = st.cols[(x[1] ? q.l : q.f)[x[0]]], col = Array.isArray(c) ? css(c) : `url(#${id}-${(x[1] ? q.l : q.f)[x[0]]})`; return `<path data-p="${i}" data-r="o${k}" d="${st.d[i]}" transform="${matrix(st.m[i])}" opacity="${num(turned(d, st, i, k))}" fill="${x[1] ? 'none' : col}"${x[1] ? ` stroke="${col}" stroke-width="${num(q.lw || 0)}" stroke-linecap="${q.cap || 'round'}" stroke-linejoin="round"` : ''}/>`; }).join('');
  const under = (n, top) => (d.parts[n[0]].mask >= 0 && !top ? [] : [...n[1].flatMap((x) => under(x)), ...(drawn(n[0]) ? [n[0]] : []), ...n[2].flatMap((x) => under(x))]);
  const node = (n) => {
    const i = n[0], q = d.parts[i], has = q.f || q.l;
    let g = `<g data-p="${i}" data-r="g"${st.o[i] < 1 ? ` opacity="${num(st.o[i])}"` : ''}${st.o[i] <= 0 ? ' display="none"' : ''}${clipOf(i)}${q.blend ? ` style="mix-blend-mode:${q.blend}"` : ''}>`;
    if (q.cut >= 0) g += `<g clip-path="url(#${id}-c${q.cut})">`;
    if (q.st) {
      const all = under(n, true);
      if (q.st[2]) { const c = rgba(q.st[2]); g += `<g opacity="${num(c[3])}" transform="translate(0 ${num(q.st[0] * 0.55)})">${all.map((j) => shape(j, [q.st[0] + 1, css([c[0], c[1], c[2], 1])], 'h', i)).join('')}</g>`; }
      g += all.map((j) => shape(j, [q.st[0], q.st[1]], 'h', i)).join('');
    }
    g += n[1].map(node).join('') + (drawn(i) && has ? shape(i, null, 's') + overs(i) : '') + n[2].map(node).join('');
    return `${g}${q.cut >= 0 ? '</g>' : ''}</g>`;
  };
  const b = (o && o.box) || [0, 0, d.w, d.h], bg = o && o.bg !== undefined ? o.bg : d.bg;
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.map(num).join(' ')}" width="${num((o && o.width) || b[2])}" height="${num((o && o.height) || b[3])}">`);
  if (defs.length) out.push(`<defs>${defs.join('')}</defs>`);
  if (bg) out.push(`<rect x="${num(b[0])}" y="${num(b[1])}" width="${num(b[2])}" height="${num(b[3])}" fill="${bg}"/>`);
  out.push(st.tree.map(node).join(''), (o && o.over) || '', '</svg>');
  return out.join('');
}
