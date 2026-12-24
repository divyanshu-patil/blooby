#include "instance.hpp"

namespace blooby {
namespace {

// slots of a part's animated values; scales, trim, blink and sticker multiply, the rest add
enum Slot { X, Y, Rot, S, Sx, Sy, Q, O, Dash, Trim, BlinkOf, Sticker, Z, IkOf, Weights };
constexpr bool mul(int slot) { return (slot > 2 && slot < 7) || (slot > 8 && slot < 12); }
constexpr double none = 1e9;
size_t u(int i) { return static_cast<size_t>(i); }

/// Moved on in small even steps, so 60 and 120 fps look the same
void follow(Spring& s, double x, double y, double k, double c, double dt) {
  const double n = std::max(1.0, std::ceil(dt / 8.34)), h = dt / 1000 / n;
  for (int i = 1; i <= n; i++) {
    const double tx = s.wx + ((x - s.wx) * i) / n, ty = s.wy + ((y - s.wy) * i) / n;
    s.vx += (k * (tx - s.x) - c * s.vx) * h; s.vy += (k * (ty - s.y) - c * s.vy) * h;
    s.x += s.vx * h; s.y += s.vy * h;
  }
  s.wx = x; s.wy = y;
}
void begin(Spring& s, double x, double y) { if (!s.on) s = {true, x, y, 0, 0, x, y}; }

/// What the pins do to a point of the part they are in: each pulls harder the nearer it is
Mat pulled(const std::vector<std::array<double, 2>>& pins, const std::vector<Mat>& B, double x, double y) {
  Mat o{};
  double all = 0;
  for (size_t j = 0; j < pins.size(); j++) { const double dx = x - pins[j][0], dy = y - pins[j][1], w = 1 / std::pow(dx * dx + dy * dy + 1, 1.5); all += w; for (size_t k = 0; k < 6; k++) o[k] += w * B[j][k]; }
  for (double& v : o) v /= all;
  return o;
}
/// What the bones do to a point, each by its share of it
Mat shared(const std::vector<double>& w, const std::vector<Mat>& B) { Mat o{}; for (size_t j = 0; j < w.size(); j++) if (w[j] != 0) for (size_t k = 0; k < 6; k++) o[k] += w[j] * B[j][k]; return o; }
bool undo(const Mat& m, Mat& out) {
  const double det = m[0] * m[3] - m[1] * m[2];
  if (std::fabs(det) < 1e-6) return false;
  out = {m[3] / det, -m[1] / det, -m[2] / det, m[0] / det, (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det};
  return true;
}
std::array<double, 2> scaleOf(const Part& q, const double* P) { const double sq = std::max(0.05, P[Q]); return {(q.sx * P[S] * P[Sx]) / std::sqrt(sq), q.sy * P[S] * P[Sy] * sq}; }

/// How far each of a row of bones turns so that the last one's tip is at x, y
void reach(const std::vector<std::array<double, 2>>& V, double x, double y, double side, std::vector<double>& out) {
  const size_t n = V.size();
  const auto own = [&](size_t j) { return std::atan2(V[j][1], V[j][0]); };
  double longs[32];
  for (size_t j = 0; j < n; j++) longs[j] = hypot(V[j][0], V[j][1]);
  const double far = hypot(x, y);
  double lo = 0, hi = n > 1 ? 6.283185 / static_cast<double>(n) : 0, ex = 0, ey = 0, bend = 0;
  for (int i = 0; i < (n > 1 ? 26 : 1); i++) {
    bend = (lo + hi) / 2; ex = 0; ey = 0;
    for (size_t j = 0; j < n; j++) { ex += longs[j] * std::cos(bend * static_cast<double>(j)); ey += longs[j] * std::sin(bend * static_cast<double>(j)); }
    if (ex * ex + ey * ey > far * far) lo = bend; else hi = bend;
  }
  const double first = std::atan2(y, x) - side * std::atan2(ey, ex);
  out.clear();
  for (size_t j = 0; j < n; j++) out.push_back(((j ? side * bend - own(j) + own(j - 1) : first - own(0)) * 180) / pi);
}

/// A hose: from 0,0 to x,y, always `length` long, so it bows out when the two ends are close
std::array<double, 8> hoseOf(double x, double y, double length, double side, double elbow) {
  double c = hypot(x, y);
  if (c == 0) c = 0.001;
  const double e = 0.18 + 0.3 * elbow;
  // an arm: the elbow is out while it hangs, and down once the hand is up
  if (std::fabs(side) > 1) { const double s = side / 2; side = s * std::max(-1.0, std::min(1.0, (2.5 * (y + s * x)) / c)); }
  double lo = 0, hi = length, h = 0;
  const double nx = (-y / c) * side, ny = (x / c) * side;
  if (c < length) for (int i = 0; i < 11; i++) {
    h = (lo + hi) / 2;
    double l = 0, px = 0, py = 0;
    for (int j = 1; j <= 8; j++) { const double t = j / 8.0, v = 1 - t, b1 = 3 * v * v * t, b2 = 3 * v * t * t, qx = (b1 * e + b2 * (1 - e) + t * t * t) * c, qy = (b1 + b2) * h; l += hypot(qx - px, qy - py); px = qx; py = qy; }
    if (l < length) lo = h; else hi = h;
  }
  return {0, 0, x * e + nx * h, y * e + ny * h, x * (1 - e) + nx * h, y * (1 - e) + ny * h, x, y};
}

/// Takes `from` rounded as the browser is given it, and says whether that is anything new
bool keep(const Outlines& from, Outlines& into) {
  bool fresh = into.size() != from.size();
  into.resize(from.size());
  for (size_t k = 0; k < from.size(); k++) {
    Outline& o = into[k];
    fresh |= o.closed != from[k].closed || o.xy.size() != from[k].xy.size();
    o.closed = from[k].closed; o.xy.resize(from[k].xy.size());
    for (size_t i = 0; i < o.xy.size(); i++) { const double v = r2(from[k].xy[i]); if (v != o.xy[i]) { o.xy[i] = v; fresh = true; } }
  }
  return fresh;
}

}  // namespace

double ease(const Ease& e, double t) {
  using K = schema::Ease;
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  switch (e.kind) {
    case K::linear: return t;
    case K::hold: return 0;
    case K::in: return t * t * t;
    case K::out: return 1 - (1 - t) * (1 - t) * (1 - t);
    case K::back: { const double v = t - 1; return 1 + 2.7 * v * v * v + 1.7 * v * v; }
    case K::elastic: return 1 + std::pow(2, -9 * t) * std::sin((t * 9 - 0.75) * 2.0944);
    case K::bounce: { const double n = 7.5625; if (t < 0.3636) return n * t * t; if (t < 0.7273) { const double v = t - 0.5455; return n * v * v + 0.75; } if (t < 0.9091) { const double v = t - 0.8182; return n * v * v + 0.9375; } const double v = t - 0.9545; return n * v * v + 0.984375; }
    case K::io: return t < 0.5 ? 4 * t * t * t : 1 - std::pow(2 - 2 * t, 3) / 2;
    case K::curve: break;
  }
  double lo = 0, hi = 1, v = t;
  for (int i = 0; i < 14; i++) { const double w = 1 - v, x = 3 * w * w * v * e.curve[0] + 3 * w * v * v * e.curve[2] + v * v * v; if (x < t) lo = v; else hi = v; v = (lo + hi) / 2; }
  const double w = 1 - v;
  return 3 * w * w * v * e.curve[1] + 3 * w * v * v * e.curve[3] + v * v * v;
}

void limb(const double* c, double a, double b, int N, Outline& out) {
  using V2 = std::array<double, 2>;
  constexpr int most = 17;
  V2 P[most], Q[most], T[most], U[most], V[most];
  N = std::min(N, most - 1);
  const auto pt = [&](double t, int k) { const double v = 1 - t; return v * v * v * c[k] + 3 * v * v * t * c[k + 2] + 3 * v * t * t * c[k + 4] + t * t * t * c[k + 6]; };
  for (int i = 0; i <= N; i++) {
    const double t = static_cast<double>(i) / N, v = 1 - t;
    const auto g = [&](int k) { return v * v * (c[k + 2] - c[k]) + 2 * v * t * (c[k + 4] - c[k + 2]) + t * t * (c[k + 6] - c[k + 4]); };
    const double dx = g(0), dy = g(1);
    double l = hypot(dx, dy);
    if (l == 0) l = 1;
    const double r = (a + (b - a) * t) / 2, x = pt(t, 0), y = pt(t, 1);
    // each side leans in as it gets thinner
    const double d = (b - a) / 6 / std::max(l, 8.0), w = hypot(1, d);
    U[i] = {(dx + dy * d) / l / w, (dy - dx * d) / l / w}; V[i] = {(dx - dy * d) / l / w, (dy + dx * d) / l / w};
    T[i] = {dx / l, dy / l}; P[i] = {x + (dy / l) * r, y - (dx / l) * r}; Q[i] = {x - (dy / l) * r, y + (dx / l) * r};
  }
  out.closed = true;
  auto& o = out.xy;
  o.assign({P[0][0], P[0][1]});
  const double k = 0.5523;
  const auto put = [&](std::initializer_list<double> v) { o.insert(o.end(), v); };
  // along one side, the end, back along the other, and the start
  const auto run = [&](const V2* S_, const V2* W, int i, int j, double s) {
    const double l = std::max(0.0, ((S_[j][0] - S_[i][0]) * W[i][0] + (S_[j][1] - S_[i][1]) * W[i][1]) * s) / 3, m = std::max(0.0, ((S_[j][0] - S_[i][0]) * W[j][0] + (S_[j][1] - S_[i][1]) * W[j][1]) * s) / 3;
    put({S_[i][0] + W[i][0] * l * s, S_[i][1] + W[i][1] * l * s, S_[j][0] - W[j][0] * m * s, S_[j][1] - W[j][1] * m * s, S_[j][0], S_[j][1]});
  };
  const auto cap = [&](const V2& A, const V2& B, const V2& t, double r) {
    const double nx = (A[0] - B[0]) / 2, ny = (A[1] - B[1]) / 2, mx = (A[0] + B[0]) / 2 + t[0] * r, my = (A[1] + B[1]) / 2 + t[1] * r;
    put({A[0] + t[0] * r * k, A[1] + t[1] * r * k, mx + nx * k, my + ny * k, mx, my, mx - nx * k, my - ny * k, B[0] + t[0] * r * k, B[1] + t[1] * r * k, B[0], B[1]});
  };
  for (int i = 0; i < N; i++) run(P, U, i, i + 1, 1);
  cap(P[N], Q[N], T[N], b / 2);
  for (int i = N; i > 0; i--) run(Q, V, i, i - 1, -1);
  cap(Q[0], P[0], {-T[0][0], -T[0][1]}, a / 2);
}

// ---------------------------------------------------------------------------

Instance::Instance(std::shared_ptr<const Doc> doc) : d_(std::move(doc)) {
  const Doc& d = *d_;
  size_t all = 0;
  for (const auto& q : d.parts) { at.push_back(all); all += Weights + u(q.w); }
  P.assign(all, 0);
  cols = d.cols; ptr = d.ptr;
  gone_.resize(d.parts.size());
  start();
}

void Instance::start(const std::string& state) {
  const Doc& d = *d_;
  t = 0; seed = 1; blink = 0; blinkT_ = -1; fresh_ = true;
  blinkIn_ = d.blink.on ? d.blink.least * 1000 * 0.6 : none;
  back = d.back; front = d.front; roots = d.roots; order = d.order; zkey_.clear();
  events.clear(); events.reserve(16);
  late_ = {}; drag_ = {};
  // a line that is drawn again counts on, so whoever keeps a copy of the last one sees that it changed
  parts.resize(d.parts.size());
  for (size_t i = 0; i < parts.size(); i++) { const uint32_t version = parts[i].version + 1; parts[i] = PartState(); parts[i].version = version; parts[i].B.assign(std::max(d.parts[i].pins.size(), d.parts[i].skin.size()), same); }
  inp.clear(); raw.clear();
  for (const auto& q : d.in) { inp.push_back(q.value); raw.push_back(q.value); }
  for (size_t i = 0; i < 4; i++) now[i] = inp[i];
  vel_.assign(d.in.size(), 0); fired_.assign(d.in.size(), 0);
  lid_.clear();
  for (const auto& c : d.ch) lid_.push_back(c.part >= 0 && !d.parts[u(c.part)].blink.empty() && (c.slot == O || c.slot >= Weights + d.parts[u(c.part)].shapes()));
  layers.assign(d.layers.size(), {});
  for (size_t i = 0; i < layers.size(); i++) {
    LayerState& l = layers[i];
    l.vals.resize(d.ch.size()); l.from.resize(d.ch.size()); l.stay.assign(d.ch.size(), 0);
    if (!state.empty()) for (size_t j = 0; j < d.layers[i].states.size(); j++) if (d.layers[i].states[j].name == state) { l.s = static_cast<int>(j); l.hold = true; }
  }
}

bool Instance::put(size_t i, double v, bool now) {
  const Input& q = d_->in[i];
  // a state it was put in by hand lasts until something is asked of it; looking about is not asking
  if (i > 3 && !now) for (auto& l : layers) l.hold = false;
  if (q.type == Input::trigger) { if (v != 0) fired_[i] = 1; return true; }
  if (std::isnan(v) || (q.type == Input::choice && v < 0)) return false;
  raw[i] = std::min(q.max, std::max(q.min, v));
  if (now) { inp[i] = raw[i]; vel_[i] = 0; }
  return true;
}
bool Instance::set(const std::string& name, double value, bool now) { const int i = d_->input(name); return i >= 0 && put(u(i), value, now); }
bool Instance::set(const std::string& name, const std::string& value, bool now) {
  const int i = d_->input(name);
  if (i < 0) return false;
  const Input& q = d_->in[u(i)];
  if (q.type == Input::trigger) return put(u(i), 1, now);
  for (size_t k = 0; k < q.options.size(); k++) if (q.options[k] == value) return put(u(i), static_cast<double>(k), now);
  return false;
}
bool Instance::point(const std::string& name, double x, double y, bool now) { const bool a = set(name + ".x", x, now); return set(name + ".y", y, now) && a; }

bool Instance::recolor(const std::string& name, const Color& color) {
  for (const auto& [n, i] : d_->names) if (n == name) { cols[u(i)] = Paint{Paint::solid, color, 0, {}}; return true; }
  return false;
}

bool Instance::holds(const Test* tests, size_t n, double since, bool done) const {
  for (size_t i = 0; i < n; i++) {
    const Test& w = tests[i];
    if (w.op == 6) { if (!fired_[u(w.input)]) return false; continue; }
    if (w.input == -1) { if (!done) return false; continue; }
    const double x = w.input == -2 ? since : w.input < 4 ? now[w.input] : raw[u(w.input)], v = w.value;
    if (!(w.op == 0 ? x == v : w.op == 1 ? x != v : w.op == 2 ? x > v : w.op == 3 ? x < v : w.op == 4 ? x >= v : x <= v)) return false;
  }
  return true;
}

bool loops(const Doc& d, const State& s) { return std::all_of(s.clips.begin(), s.clips.end(), [&](int c) { return d.clips[u(c)].loop; }); }

/// How much of its state the first layer plays: all of it, unless a part was asked for
void Instance::part(double& from, double& to) const {
  const LayerState& l = layers[0];
  const double ms = d_->layers[0].states[u(l.s)].ms;
  from = 0; to = ms;
  if (how.to <= how.from || (how.in >= 0 && how.in != l.s) || how.from >= ms) return;
  from = std::max(0.0, how.from); to = std::min(ms, how.to);
}
double Instance::lap() const { if (layers.empty()) return 0; double a, b; part(a, b); return (b - a) * (how.bounce ? 2 : 1); }

/// The moment of its state a layer is read at. As made that is how long it has been in it, to the last digit
double Instance::clock(size_t i) const {
  const LayerState& l = layers[i];
  const double far = t - l.at;
  if (i || how.plain()) return far;
  const State& s = d_->layers[0].states[u(l.s)];
  if (s.ms <= 0) return far;
  double a, b;
  part(a, b);
  const bool round = loops(*d_, s);
  const double len = b - a, one = lap(), end = round ? one * how.rounds : one;
  const bool over = end > 0 && far >= end;
  // the end of a round is not the start of the next, which is what a clip that loops takes it for
  const double least = round ? 1e-6 : 0;
  if (a == 0 && b == s.ms && !how.back && !how.bounce) return over ? end - least : far;
  double x = over ? one : std::fmod(far, one);
  if (how.bounce && x > len) x = 2 * len - x;
  return std::min(a + (how.back ? len - x : x), s.ms - least);
}
double Instance::moment() const {
  if (layers.empty()) return 0;
  const State& s = d_->layers[0].states[u(layers[0].s)];
  return s.ms <= 0 ? 0 : loops(*d_, s) ? std::fmod(clock(0), s.ms) : std::min(clock(0), s.ms);
}
void Instance::moveTo(double ms) {
  if (layers.empty()) return;
  double a, b;
  part(a, b);
  const double x = std::clamp(ms, a, b) - a;
  layers[0].at = t - (how.back ? b - a - x : x);
}

/// Everything one state says at a moment, as one number per channel
void Instance::values(const State& state, double t, std::vector<double>& out) {
  const Doc& d = *d_;
  out.resize(d.ch.size()); said_.assign(d.ch.size(), 0);
  for (size_t c = 0; c < out.size(); c++) out[c] = mul(d.ch[c].slot) ? 1 : 0;
  const auto add = [&](int channel, double v) {
    const size_t c = u(channel);
    const Channel& at = d.ch[c];
    // opacity is kept as the difference from how the part was drawn. The first to say it says it; one more is that much of it
    if (at.slot == O && at.part >= 0) { const double own = d.parts[u(at.part)].o; out[c] = said_[c] ? (out[c] + own) * (v + own) - own : v; said_[c] = 1; } else if (mul(at.slot)) out[c] *= v; else out[c] += v;
  };
  for (int p : state.poses) for (const auto& [c, v] : d.poses[u(p)]) add(c, v);
  for (int i : state.clips) {
    const Clip& clip = d.clips[u(i)];
    const double when = clip.loop ? std::fmod(t, clip.ms) : std::min(t, clip.ms);
    for (const Track& track : clip.tracks) {
      const auto& keys = track.keys;
      size_t a = 0;
      while (a + 1 < keys.size() && keys[a + 1].t <= when) a++;
      const Key& k = keys[a];
      if (a + 1 < keys.size() && when >= k.t) { const Key& n = keys[a + 1]; double span = n.t - k.t; if (span == 0) span = 1; add(track.channel, k.v + (n.v - k.v) * ease(n.ease, (when - k.t) / span)); } else add(track.channel, k.v);
    }
  }
}

void Instance::enter(size_t i, int to, const Mix* mix, const double* ms) {
  static const Mix plain;
  const Doc& d = *d_;
  LayerState& l = layers[i];
  const State &s = d.layers[i].states[u(to)], &was = d.layers[i].states[u(l.s)];
  const Mix& m = mix ? *mix : s.mixed && !ms ? s.mix : plain;
  // an app that says how long it takes means all of it
  const bool asked = !ms && how.mix >= 0;
  const double over = ms ? *ms : asked ? how.mix : m.ms;
  // some parts may take their own time over it
  l.how = m.own.empty() || asked ? nullptr : &m; l.wait = asked ? 0 : m.after; l.end = over + l.wait;
  if (l.how) { l.own.assign(d.ch.size(), -1); for (size_t k = 0; k < m.own.size(); k++) { l.own[u(m.own[k].channel)] = static_cast<int>(k); l.end = std::max(l.end, m.own[k].ms + m.own[k].after); } }
  // what a clip carried off stays there while it fades: a z does not slide back down. Unless the next state plays it on
  values(s, 0, next_);
  std::fill(l.stay.begin(), l.stay.end(), 0); std::fill(gone_.begin(), gone_.end(), 0);
  const auto plays = [&](int c) { for (int k : s.clips) for (const auto& t : d.clips[u(k)].tracks) if (t.channel == c) return true; return false; };
  for (int c : was.clips) for (const auto& t : d.clips[u(c)].tracks) { const Channel& q = d.ch[u(t.channel)]; if (q.part >= 0 && q.slot == O && d.parts[u(q.part)].o + next_[u(t.channel)] <= 0.001 && !plays(t.channel)) gone_[u(q.part)] = 1; }
  for (int c : was.clips) for (const auto& t : d.clips[u(c)].tracks) { const Channel& q = d.ch[u(t.channel)]; if (q.part >= 0 && gone_[u(q.part)] && q.slot < O) l.stay[u(t.channel)] = 1; }
  l.mixing = l.end > 0;
  if (l.mixing) l.from = l.vals;
  l.mix = over; l.ease = m.ease; l.s = to; l.at = t;
  events.push_back({Event::state, static_cast<int>(i), to});
  if (!s.emit.empty()) events.push_back({Event::emit, static_cast<int>(i), to});
}

bool Instance::go(const std::string& name, const double* mixMs) {
  bool ok = false;
  for (size_t i = 0; i < layers.size(); i++) { const auto& states = d_->layers[i].states; for (size_t j = 0; j < states.size(); j++) if (states[j].name == name) { enter(i, static_cast<int>(j), nullptr, mixMs); layers[i].hold = true; ok = true; } }
  return ok;
}

/// The layers under each part, back to front, by the z they have now
void Instance::arrange(std::vector<int> nodes, std::vector<int>& into) {
  const Doc& d = *d_;
  const auto z = [&](int i) { return d.parts[u(i)].z + p(i)[Z]; };
  std::stable_sort(nodes.begin(), nodes.end(), [&](int a, int b) { const double x = z(a) - z(b), y = x != 0 ? x : d.parts[u(a)].ztie - d.parts[u(b)].ztie; return y < 0; });
  for (int i : nodes) {
    std::vector<int> under, over;
    for (const auto* kids : {&d.back[u(i)], &d.front[u(i)]}) for (int k : *kids) (z(k) < 0 ? under : over).push_back(k);
    back[u(i)].clear(); front[u(i)].clear();
    arrange(std::move(under), back[u(i)]);
    order.push_back(i);
    arrange(std::move(over), front[u(i)]);
  }
  into = std::move(nodes);
}
void Instance::arrange() {
  key_.clear();
  for (size_t i = 0; i < parts.size(); i++) key_.push_back(r2(p(static_cast<int>(i))[Z]));
  if (key_ == zkey_) return;
  zkey_ = key_; order.clear();
  arrange(d_->roots, roots);
}

double Instance::turning(int i, int k) const { const Part& q = d_->parts[u(i)]; const Over& x = q.ov[u(k)]; return unit(p(i)[Weights + q.shapes() + (x.line ? q.fills() : 0) + x.color - 1]); }

// ---------------------------------------------------------------------------

void Instance::inputs(double dt) {
  for (size_t i = 0; i < raw.size(); i++) {
    const Input& q = d_->in[i];
    if (q.type == Input::trigger) continue;
    const double n = std::max(1.0, std::ceil(dt / 8.34)), h = dt / 1000 / n, lazy = i < 2 && ptr.smooth >= 0 ? 30 * std::pow(0.15, ptr.smooth) : 0, k = lazy != 0 ? lazy * lazy : q.k, c = lazy != 0 ? 1.52 * lazy : q.c;
    for (int j = 0; j < n; j++) { vel_[i] += (k * (raw[i] - inp[i]) - c * vel_[i]) * h; inp[i] += vel_[i] * h; }
  }
}

void Instance::blinks(double dt) {
  const Blink& b = d_->blink;
  if (b.on) {
    const auto rand = [&] { seed = (seed * 16807) % 2147483647; return static_cast<double>(seed) / 2147483647.0; };
    if (blinkT_ < 0) { blinkIn_ -= dt; if (blinkIn_ <= 0) blinkT_ = 0; } else blinkT_ += dt;
    if (blinkT_ >= b.close + b.open + 30) { blinkT_ = -1; blinkIn_ = rand() < b.twice ? 90 : (b.least + (b.most - b.least) * rand()) * 1000; }
    blink = blinkT_ < 0 ? 0 : blinkT_ < b.close ? ease({schema::Ease::out, {}}, blinkT_ / b.close) : 1 - ease({schema::Ease::io, {}}, (blinkT_ - b.close - 30) / b.open);
  }
  if (d_->blinkIn >= 0) inp[u(d_->blinkIn)] = raw[u(d_->blinkIn)] = blink;
}

void Instance::machine(double dt) {
  for (size_t i = 0; i < layers.size(); i++) {
    LayerState& l = layers[i];
    const Layer& layer = d_->layers[i];
    const State& s = layer.states[u(l.s)];
    const double since = t - l.at;
    const bool done = since >= (i || how.plain() ? s.ms : lap() * (loops(*d_, s) ? std::max(1, how.rounds) : 1));
    if (dt > 0) {
      bool moved = false;
      if (!l.hold) for (const Move& m : layer.moves) {
        const bool from = m.any ? m.to != l.s || std::any_of(m.when.begin(), m.when.end(), [](const Test& w) { return w.op == 6; }) : std::find(m.from.begin(), m.from.end(), l.s) != m.from.end();
        if (from && holds(m.when.data(), m.when.size(), since, done)) { enter(i, m.to, m.mixed ? &m.mix : nullptr); moved = true; break; }
      }
      if (!moved && s.then >= 0 && (s.stay != 0 ? since >= s.stay : done)) enter(i, s.then, nullptr);
    }
    values(layer.states[u(l.s)], clock(i), now_);
    if (l.mixing) {
      const double far = t - l.at;
      if (far >= l.end) l.mixing = false;
      else {
        const double e = ease(l.ease, l.mix != 0 ? (far - l.wait) / l.mix : far >= l.wait ? 1 : 0);
        for (size_t c = 0; c < now_.size(); c++) {
          if (l.stay[c]) { now_[c] = l.from[c]; continue; }
          const OwnMix* o = l.how && l.own[c] >= 0 ? &l.how->own[u(l.own[c])] : nullptr;
          double k = o ? ease(o->ease, o->ms != 0 ? (far - o->after) / o->ms : far >= o->after ? 1 : 0) : e;
          // an eye closes as in a blink: its colour comes last, and goes first when it opens
          if (lid_[c]) k = std::fabs(now_[c]) > std::fabs(l.from[c]) ? k * k * k : 1 - (1 - k) * (1 - k) * (1 - k);
          now_[c] = l.from[c] + (now_[c] - l.from[c]) * k;
        }
      }
    }
    std::swap(l.vals, now_);
  }
  // a tick of no time takes no turn, so a tap waits for the next
  if (dt > 0) std::fill(fired_.begin(), fired_.end(), 0);
}

/// Each part's own values: the states, then its rules
void Instance::rules(double dt) {
  const Doc& d = *d_;
  const int n = static_cast<int>(parts.size());
  for (int i = 0; i < n; i++) { double* v = p(i); for (int s = 0; s < Weights + d.parts[u(i)].w; s++) v[s] = mul(s) ? 1 : 0; }
  for (size_t i = 0; i < 4; i++) now[i] = inp[i];
  // a clip can look about and turn it too: that comes on top of what the pointer does
  for (size_t c = 0; c < d.ch.size(); c++) { const Channel& q = d.ch[c]; for (const auto& l : layers) { const double v = l.vals[c]; if (q.part < 0) now[-1 - q.slot] += v; else if (mul(q.slot)) p(q.part)[q.slot] *= v; else p(q.part)[q.slot] += v; } }
  const double lx = now[0], ly = now[1], tx = now[2] * 1.5708, ty = now[3] * 1.5708;
  sinX_ = std::sin(tx); cosX_ = std::cos(tx); sinY_ = std::sin(ty); cosY_ = std::cos(ty);
  // the eyes go first and the head comes after them
  begin(late_, lx, ly); follow(late_, lx, ly, 110, 17.5, dt);
  for (int i = 0; i < n; i++) {
    const Part& q = d.parts[u(i)];
    double* v = p(i);
    const auto add = [&](int s, double by) { if (mul(s)) v[s] *= by; else v[s] += by; };
    for (const auto& m : q.move) { const int s = static_cast<int>(m[0]); const double by = m[1] * std::sin(6.28319 * ((t / 1000) * m[2] + m[3])); add(s, mul(s) ? 1 + by : by); }
    for (const Drive& m : q.drive) {
      const Input& a = d.in[u(m.input)];
      double span = a.max - a.min;
      if (span == 0) span = 1;
      const double x = m.input < 2 && q.late ? (m.input ? late_.y : late_.x) : m.input < 4 ? now[m.input] : inp[u(m.input)], far = unit((x - a.min) / span) * static_cast<double>(m.values.size() - 1), k = std::min(static_cast<double>(m.values.size()) - 2, std::floor(far));
      const size_t j = static_cast<size_t>(k);
      add(m.slot, m.values[j] + (m.values[j + 1] - m.values[j]) * (far - k));
    }
    if (q.looks) { const double x = q.late ? late_.x : lx, y = q.late ? late_.y : ly; v[X] += x * q.look[0]; v[Y] += y * q.look[1]; v[Rot] += x * q.look[2]; }
    // a blink that is a shape or a colour takes what the pose has left of it: an eye that is shut already stays as it is
    for (size_t j = 0; j < q.blink.size(); j++) {
      const auto& [s, to] = q.blink[j];
      const int nv = q.shapes(), from = s < Weights + nv ? Weights : Weights + nv, end = s < Weights + nv ? Weights + nv : Weights + q.w;
      double b = blink * v[BlinkOf];
      if (s >= Weights) { double on = 0; for (int k = from; k < end; k++) on += v[k]; b *= unit(1 - on); if (j) b = b * b * b; }
      add(s, mul(s) ? 1 + (to - 1) * b : to * b);
    }
    for (const auto& m : q.limit) { double& x = v[static_cast<int>(m[0])]; x = std::min(m[2], std::max(m[1], x)); }
    Spring& g = parts[u(i)].grab;
    const bool on = drag_.part == i;
    if (on || g.on) {
      begin(g, 0, 0);
      double far = on ? hypot(drag_.x, drag_.y) : 1;
      if (far == 0) far = 1;
      const double k = on ? (q.grab * (1 - std::exp(-far / q.grab))) / far : 0;
      follow(g, on ? drag_.x * k : 0, on ? drag_.y * k : 0, on ? 500 : 220, on ? 34 : 11, dt);
      v[X] += g.x; v[Y] += g.y;
    }
  }
}

/// Where all that puts it: its joint on the part it hangs from, turned and scaled about its own pivot
void Instance::place(int i, double dt) {
  const Doc& d = *d_;
  const Part& q = d.parts[u(i)];
  PartState& st = parts[u(i)];
  double* v = p(i);
  for (const Copy& c : q.copy) { const double x = p(c.part)[c.slot]; if (c.slot == Rot) continue; if (mul(c.slot)) v[c.slot] *= 1 + (x - 1) * c.much; else v[c.slot] += x * c.much; }
  Mat M = q.p < 0 ? Mat{cosX_, 0, 0, cosY_, d.w / 2, d.h / 2} : parts[u(q.p)].m;
  // a pin held to another part goes with that; anything else on a part with pins goes with the skin under it
  if (q.on.part >= 0) M = times(parts[u(q.on.part)].m, q.on.back);
  else if (q.pin < 0 && q.p >= 0 && !d.parts[u(q.p)].pins.empty()) M = times(M, pulled(d.parts[u(q.p)].pins, parts[u(q.p)].B, q.x, q.y));
  else if (!q.held.empty()) M = times(M, shared(q.held, parts[u(q.p)].B));
  const double ax = q.x + v[X] + q.px, ay = q.y + v[Y] + q.py;
  double ex = M[0] * ax + M[2] * ay + M[4] + q.lift * sinX_, ey = M[1] * ax + M[3] * ay + M[5] + q.lift * sinY_, rot = q.rot + v[Rot];
  if (q.lags) {
    const double max = q.lag[2] != 0 ? q.lag[2] : none;
    begin(st.lag, ex, ey);
    follow(st.lag, ex, ey, q.lag[0], q.lag[1], dt);
    const double ox = st.lag.x - ex, oy = st.lag.y - ey, far = hypot(ox, oy), k = far > max ? max / far : 1;
    ex += ox * k; ey += oy * k;
  }
  if (q.aim >= 0) {
    const Mat& T = parts[u(q.aim)].m;
    const double hx = T[4] - ex, hy = T[5] - ey, ux = M[0] * q.tip[0] + M[2] * q.tip[1], uy = M[1] * q.tip[0] + M[3] * q.tip[1];
    rot += ((std::atan2(ux * hy - uy * hx, ux * hx + uy * hy) * 180) / pi) * q.aimed;
  }
  for (const Copy& c : q.copy) if (c.slot == Rot) rot += parts[u(c.part)].turned * c.much;
  double wide = 1, tall = 1;
  if (q.ik.to >= 0) {
    // the bones of a limb, from this one on, as long as they are now
    const Mat& T = parts[u(q.ik.to)].m;
    double det = M[0] * M[3] - M[1] * M[2];
    if (det == 0) det = 1e-6;
    const double wx = T[0] * q.ik.x + T[2] * q.ik.y + T[4] - ex, wy = T[1] * q.ik.x + T[3] * q.ik.y + T[5] - ey;
    const int end = q.chain.back().part;
    const double hold = unit(d.parts[u(end)].mix + p(end)[IkOf]);
    double cx = 1, cy = 1, all = 0;
    reach_.clear(); was_.clear();
    for (size_t j = 0; j < q.chain.size(); j++) {
      const Part::Bone& n = q.chain[j];
      const auto k = scaleOf(d.parts[u(n.part)], p(n.part));
      cx *= k[0]; cy *= k[1];
      reach_.push_back({n.x * cx, n.y * cy}); all += hypot(n.x * cx, n.y * cy);
      was_.push_back(j ? d.parts[u(n.part)].rot + p(n.part)[Rot] : rot);
    }
    double vx = (M[3] * wx - M[2] * wy) / det, vy = (M[0] * wy - M[1] * wx) / det, far = hypot(vx, vy);
    if (far == 0) far = 1e-3;
    if (q.ik.stretch && far > all) { const double k = 1 + (far / all - 1) * hold; if (std::fabs(q.chain[0].x) >= std::fabs(q.chain[0].y)) wide = k; else tall = k; }
    else if (q.ik.soft != 0 && far > all - q.ik.soft) { const double k = (all - q.ik.soft * std::exp(-(far - all + q.ik.soft) / q.ik.soft)) / far; vx *= k; vy *= k; }
    reach(reach_, vx, vy, q.ik.side, to_);
    for (size_t j = 0; j < to_.size(); j++) { const double by = to_[j] - was_[j], r = was_[j] + (by - 360 * jsRound(by / 360)) * hold; if (j) { PartState& b = parts[u(q.chain[j].part)]; b.bend = r; b.bent = true; } else rot = r; }
  } else if (st.bent) rot = st.bend;
  st.turned = rot - q.rot;
  if (q.swings) {
    // the far end trails on a spring; the turn is whatever gets there
    const double a0 = (rot * pi) / 180, c0 = std::cos(a0), s0 = std::sin(a0), vx = q.tip[0] * c0 - q.tip[1] * s0, vy = q.tip[0] * s0 + q.tip[1] * c0, ux = M[0] * vx + M[2] * vy, uy = M[1] * vx + M[3] * vy;
    begin(st.tip, ex + ux, ey + uy);
    follow(st.tip, ex + ux, ey + uy, q.swing[0], q.swing[1], dt);
    // left behind past its own joint it would turn over in one frame, so there it only comes straight
    const double hx = st.tip.x - ex, hy = st.tip.y - ey, max = q.swing[2] != 0 ? q.swing[2] : 60, much = q.swing[3] != 0 ? q.swing[3] : 1;
    const double a = ((std::atan2(ux * hy - uy * hx, std::max(std::fabs(ux * hx + uy * hy), 0.1 * (ux * ux + uy * uy))) * 180) / pi) * much * (M[0] * M[3] - M[1] * M[2] < 0 ? -1 : 1);
    rot += max * std::tanh(a / max);
  }
  const auto size = scaleOf(q, v);
  const double sx = size[0] * wide, sy = size[1] * tall, r = (rot * pi) / 180, co = std::cos(r), si = std::sin(r);
  const double a = (M[0] * co + M[2] * si) * sx, b = (M[1] * co + M[3] * si) * sx, c = (-M[0] * si + M[2] * co) * sy, e = (-M[1] * si + M[3] * co) * sy;
  st.m = {a, b, c, e, ex - a * q.px - c * q.py, ey - b * q.px - e * q.py};
  Mat away;
  if (q.pin >= 0) parts[u(q.p)].B[u(q.pin)] = undo(parts[u(q.p)].m, away) ? times(times(away, st.m), q.pinBack) : same;
  if (!q.skin.empty()) { const bool ok = undo(st.m, away); for (size_t j = 0; j < q.skin.size(); j++) st.B[j] = ok ? times(times(away, parts[u(q.skin[j].part)].m), q.skin[j].back) : same; }
  st.o = q.shows && !holds(&q.show, 1, 0, false) ? 0 : unit(q.o + v[O]);
  st.a = st.o * (q.p < 0 ? 1 : parts[u(q.p)].a);
}

/// Its outline now: between the shapes it can be, and pulled about by its pins or its bones
void Instance::outlineOf(int i, Outlines& out) {
  const Part& q = d_->parts[u(i)];
  const PartState& st = parts[u(i)];
  const double* w = p(i) + Weights;
  out = q.v[0];
  for (size_t j = 1; j < q.v.size(); j++) for (size_t k = 0; k < out.size(); k++) for (size_t n = 0; n < out[k].xy.size(); n++) out[k].xy[n] += w[j - 1] * (q.v[j][k].xy[n] - q.v[0][k].xy[n]);
  if (!q.skin.empty()) {
    // a handle goes with the point it belongs to, and leans the way the shares are changing there: a smooth line stays smooth
    for (size_t k = 0; k < out.size(); k++) {
      auto& s = out[k].xy;
      share_ = s;
      const size_t points = (s.size() - 2) / 6 + 1;
      for (size_t n = 0; n < points; n++) {
        const size_t e = n * 6;
        const double x = share_[e], y = share_[e + 1];
        const Mat m = shared(q.sw[k][n], st.B), g = shared(q.sg[k][n], st.B);
        const double gx = g[0] * x + g[2] * y + g[4], gy = g[1] * x + g[3] * y + g[5];
        for (size_t j = e < 2 ? e : e - 2; j < std::min(e + 4, s.size()); j += 2) {
          const double l = (j < e ? -1 : 1) * hypot(share_[j] - x, share_[j + 1] - y);
          s[j] = m[0] * share_[j] + m[2] * share_[j + 1] + m[4] + l * gx; s[j + 1] = m[1] * share_[j] + m[3] * share_[j + 1] + m[5] + l * gy;
        }
      }
    }
  } else if (!q.pins.empty()) {
    for (auto& s : out) for (size_t n = 0; n < s.xy.size(); n += 2) { const double x = s.xy[n], y = s.xy[n + 1]; const Mat m = pulled(q.pins, st.B, x, y); s.xy[n] = m[0] * x + m[2] * y + m[4]; s.xy[n + 1] = m[1] * x + m[3] * y + m[5]; }
  }
}

/// A colour with others mixed over it. A gradient has nothing mixed into it: what it turns into is drawn over it
Fill Instance::paint(const std::vector<int>& list, const double* w) const {
  const Paint& base = cols[u(list[0])];
  if (base.kind == Paint::none) return {};
  if (base.kind != Paint::solid) return {Fill::gradient, {}, list[0]};
  Color c = base.color;
  for (size_t i = 1; i < list.size(); i++) {
    const double k = unit(w[i - 1]);
    const Paint& to = cols[u(list[i])];
    if (k > 0.001 && to.kind == Paint::solid) c = {c.r + (to.color.r - c.r) * k, c.g + (to.color.g - c.g) * k, c.b + (to.color.b - c.b) * k, c.a + (to.color.a - c.a) * k};
  }
  return {Fill::solid, {jsRound(c.r), jsRound(c.g), jsRound(c.b), c.a < 1 ? r3(c.a) : 1}, 0};
}

/// Outlines and colours
void Instance::draw(double dt) {
  const Doc& d = *d_;
  for (size_t i = 0; i < parts.size(); i++) {
    const Part& q = d.parts[i];
    PartState& st = parts[i];
    const double* v = p(static_cast<int>(i));
    if (q.hose.to >= 0) {
      const Mat &T = parts[u(q.hose.to)].m, &m = st.m;
      double det = m[0] * m[3] - m[1] * m[2];
      if (det == 0) det = 1e-6;
      const double wx = T[0] * q.hose.x + T[2] * q.hose.y + T[4] - m[4], wy = T[1] * q.hose.x + T[3] * q.hose.y + T[5] - m[5];
      const auto h = hoseOf((m[3] * wx - m[2] * wy) / det, (m[0] * wy - m[1] * wx) / det, q.hose.length, q.hose.side, q.hose.elbow);
      a_.resize(1);
      if (q.hose.a != 0) limb(h.data(), q.hose.a, q.hose.b, 8, a_[0]); else { a_[0].closed = false; a_[0].xy.assign(h.begin(), h.end()); }
      if (keep(a_, st.outline)) st.version++;
    } else if (!q.v.empty()) {
      key_.clear();
      for (int j = 0; j < q.shapes(); j++) key_.push_back(r2(v[Weights + j] * 10));
      for (const Mat& b : st.B) for (size_t k = 0; k < 6; k++) key_.push_back(jsRound(b[k] * (k < 4 ? 1000 : 20)));
      if (!st.keyed || key_ != st.key) {
        st.keyed = true; st.key = key_;
        outlineOf(static_cast<int>(i), a_);
        if (keep(a_, st.outline)) st.version++;
        // bent out of the box it was drawn in, so where it can be pressed goes with it
        if (!st.B.empty()) { double a = none, b = none, c = -none, e = -none; for (const auto& s : a_) for (size_t j = 0; j < s.xy.size(); j += 6) { a = std::min(a, s.xy[j]); c = std::max(c, s.xy[j]); b = std::min(b, s.xy[j + 1]); e = std::max(e, s.xy[j + 1]); } st.box = {a, b, c, e}; st.boxed = true; }
      }
    }
    const int nv = q.shapes();
    if (!q.f.empty() && (fresh_ || q.f.size() > 1 || dt == 0)) st.f = paint(q.f, v + Weights + nv);
    if (!q.l.empty() && (fresh_ || q.l.size() > 1 || dt == 0)) st.l = paint(q.l, v + Weights + nv + q.fills());
    if (!q.dash.empty() || q.trim) {
      const double on = unit(v[Trim]) * q.len;
      st.phase = 0; st.dash.clear(); st.dashed = true;
      if (v[Trim] >= 0.999 || !q.trim) { if (q.dash.empty()) st.dashed = false; else { st.dash.assign(q.dash.begin(), q.dash.end()); st.phase = -v[Dash]; } }
      else if (q.dash.empty()) { st.dash.push_back(r2(on)); st.dash.push_back(r2(q.len + 9)); }
      else {
        double far = 0;
        size_t j = 0;
        while (far < on && j < 4096) { const double l = std::min(q.dash[j % q.dash.size()], on - far); st.dash.push_back(r2(l)); far += l; j++; }
        if (j % 2 == 0) st.dash.push_back(0);
        st.dash.push_back(r2(q.len * 2));
      }
    }
  }
  fresh_ = false;
}

void Instance::tick(double dt) {
  dt = std::min(100.0, std::max(0.0, dt)); t += dt;
  inputs(dt);
  blinks(dt);
  machine(dt);
  rules(dt);
  for (int i = 0; i < static_cast<int>(parts.size()); i++) place(i, dt);
  if (d_->zs) arrange();
  draw(dt);
}

void Instance::settle() {
  const auto busy = [&] {
    for (size_t i = 0; i < layers.size(); i++) {
      const LayerState& l = layers[i];
      const Layer& layer = d_->layers[i];
      if (l.mixing || layer.states[u(l.s)].then >= 0) return true;
      for (const Move& m : layer.moves) if ((m.any || std::find(m.from.begin(), m.from.end(), l.s) != m.from.end()) && m.to != l.s && std::all_of(m.when.begin(), m.when.end(), [](const Test& w) { return w.input < 0; })) return true;
    }
    return false;
  };
  for (double ms = 0; ms < 12000 && (ms < 800 || busy()); ms += 33) tick(33);
  // always at the same moment of its loops, eyes open: one state is one picture, however often it is asked for
  const double when = t, next = blinkIn_;
  std::vector<std::pair<double, bool>> was;
  for (const auto& l : layers) was.emplace_back(l.at, l.hold);
  blinkT_ = -1; blinkIn_ = none;
  for (int n = 0; n < 60; n++) { t = 12000 - 33; for (auto& l : layers) { l.at = 0; l.hold = true; } tick(33); }
  t = when; blinkIn_ = std::max(next, 500.0);
  for (size_t i = 0; i < was.size(); i++) { layers[i].at = was[i].first; layers[i].hold = was[i].second; }
}

void Instance::lookAt(double dx, double dy, double w, double far) {
  if (!ptr.follow) return;
  const Doc& d = *d_;
  double x = 0, y = 0;
  int n = 0;
  for (size_t i = 0; i < parts.size(); i++) if (!d.parts[i].blink.empty()) { x += parts[i].m[4] - d.w / 2; y += parts[i].m[5] - d.h / 2; n++; }
  if (n) { dx -= (x / n) * (w / d.w); dy -= (y / n) * (w / d.w); }
  const double l = hypot(dx, dy), k = ptr.amount / hypot(l, (far * 0.45) / ptr.sensitivity);
  if (ptr.near != 0 && l > ptr.near * w) point("look", 0, 0); else point("look", dx * k, dy * k);
}

int Instance::hit(double x, double y, Wants wants) const {
  const Doc& d = *d_;
  for (size_t n = order.size(); n-- > 0;) {
    const int i = order[n];
    const Part& q = d.parts[u(i)];
    const PartState& st = parts[u(i)];
    const Mat& m = st.m;
    const double det = m[0] * m[3] - m[1] * m[2], pad = 4;
    if ((!st.boxed && !q.boxed) || st.o == 0 || std::fabs(det) < 1e-6) continue;
    const auto& b = st.boxed ? st.box : q.box;
    const double wx = x - m[4], wy = y - m[5], px = (m[3] * wx - m[2] * wy) / det, py = (m[0] * wy - m[1] * wx) / det;
    if (px < b[0] - pad || px > b[2] + pad || py < b[1] - pad || py > b[3] + pad) continue;
    for (int j = i; j >= 0; j = d.parts[u(j)].p) { const Part& o = d.parts[u(j)]; if (wants == Wants::any || (wants == Wants::tap ? o.taps : o.grabs)) return j; }
  }
  return -1;
}

}  // namespace blooby
