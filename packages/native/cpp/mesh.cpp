#include "mesh.hpp"

namespace blooby {
namespace {

struct Cells {
  const int32_t* at;
  int32_t cell() { return *at++; }
  float f() { return std::bit_cast<float>(*at++); }
  Mat matrix() { Mat m; for (double& v : m) v = f(); return m; }
};
double scaleOf(const Mat& m) { return std::max(hypot(m[0], m[1]), hypot(m[2], m[3])); }

}  // namespace

void Mesh::learn(const std::vector<int32_t>& updates) {
  Cells c{updates.data()};
  for (const int32_t* end = updates.data() + updates.size(); c.at < end;) {
    const bool path = c.cell() == static_cast<int32_t>(Op::path);
    const size_t id = static_cast<size_t>(c.cell());
    if (path) {
      if (id >= paths_.size()) paths_.resize(id + 1);
      Flat& f = paths_[id];
      f.verbs.clear(); f.xy.clear(); f.scale = -1;
      for (int n = c.cell(); n; n--) f.verbs.push_back(static_cast<uint8_t>(c.cell()));
      for (int n = c.cell(); n; n--) f.xy.push_back(c.f());
      f.x0 = f.y0 = 1e9f; f.x1 = f.y1 = -1e9f;
      for (size_t n = 0; n + 1 < f.xy.size(); n += 2) { f.x0 = std::min(f.x0, f.xy[n]); f.x1 = std::max(f.x1, f.xy[n]); f.y0 = std::min(f.y0, f.xy[n + 1]); f.y1 = std::max(f.y1, f.xy[n + 1]); }
    } else {
      if (id >= gradients_.size()) gradients_.resize(id + 1);
      Gradient& g = gradients_[id];
      g.kind = static_cast<uint32_t>(c.cell());
      for (float& v : g.axis) v = c.f();
      const uint32_t n = static_cast<uint32_t>(c.cell());
      // one that changes keeps its place: a colour on its way to another is a new gradient on every frame
      if (n > g.stops) { g.stop = static_cast<uint32_t>(stops.size()); stops.resize(stops.size() + n); }
      g.stops = n;
      for (uint32_t k = 0; k < n; k++) { Stop& s = stops[g.stop + k]; s.at = c.f(); s.r = c.f(); s.g = c.f(); s.b = c.f(); s.a = c.f(); }
    }
  }
}

/// An outline as straight pieces, none of them a twentieth of a pixel away from the curve. Kept until it is drawn a good deal bigger
const Mesh::Flat* Mesh::flat(size_t id, const Mat& m) {
  if (id >= paths_.size() || paths_[id].verbs.empty()) return nullptr;
  Flat& f = paths_[id];
  const double scale = std::max(1e-3, scaleOf(m));
  if (f.scale >= scale && f.scale < scale * 4) return &f;
  f.scale = scale * 1.25; f.points.clear(); f.subs.clear();
  const float* p = f.xy.data();
  float x = 0, y = 0;
  const auto to = [&](float a, float b) { f.points.push_back(a); f.points.push_back(b); x = a; y = b; };
  for (const uint8_t v : f.verbs) {
    if (v == moveTo) { f.subs.push_back({f.points.size() / 2, 0, false}); to(p[0], p[1]); p += 2; }
    else if (v == lineTo) { to(p[0], p[1]); p += 2; }
    else if (v == curveTo) {
      const float x0 = x, y0 = y;
      const double bend = std::max(hypot(x0 - 2.0 * p[0] + p[2], y0 - 2.0 * p[1] + p[3]), hypot(p[0] - 2.0 * p[2] + p[4], p[1] - 2.0 * p[3] + p[5]));
      const int n = static_cast<int>(std::min(200.0, std::max(1.0, std::ceil(std::sqrt(0.75 * bend * f.scale / 0.05)))));
      for (int k = 1; k < n; k++) { const float t = static_cast<float>(k) / static_cast<float>(n), u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t; to(a * x0 + b * p[0] + c * p[2] + d * p[4], a * y0 + b * p[1] + c * p[3] + d * p[5]); }
      to(p[4], p[5]); p += 6;
    } else if (!f.subs.empty()) f.subs.back().closed = true;
    if (!f.subs.empty()) f.subs.back().to = f.points.size() / 2;
  }
  return &f;
}

Draw& Mesh::draw(Quad kind) { Draw& d = draws.emplace_back(); d = {}; d.kind = static_cast<uint32_t>(kind); d.clip = clip_; d.into = into_; d.rule = 3; return d; }

void Mesh::step(Quad kind, size_t first, size_t count) {
  if (!count) return;
  if (!steps.empty()) { Step& s = steps.back(); const bool pieces = kind == Quad::edge || kind == Quad::line; if ((pieces ? s.kind == kind : s.kind >= Quad::paint) && s.first + s.count == first) { s.count += static_cast<uint32_t>(count); return; } }
  steps.push_back({kind, static_cast<uint32_t>(first), static_cast<uint32_t>(count)});
}

/// Where an outline is on the screen, whole pixels, as much of it as there is to see
void Mesh::place(Draw& d, const Flat& f, const Mat& m, double line) {
  for (size_t k = 0; k < 4; k++) d.m[k] = static_cast<float>(m[k]);
  d.at[0] = static_cast<float>(m[4]); d.at[1] = static_cast<float>(m[5]); d.half = static_cast<float>(line);
  double x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const double x : {f.x0, f.x1}) for (const double y : {f.y0, f.y1}) { const double a = m[0] * x + m[2] * y + m[4], b = m[1] * x + m[3] * y + m[5]; x0 = std::min(x0, a); x1 = std::max(x1, a); y0 = std::min(y0, b); y1 = std::max(y1, b); }
  const double by = line * 1.5 * scaleOf(m) + (line > 0 ? 2 : 0);
  d.box[0] = static_cast<float>(std::max<double>(seen_[0], std::floor(x0 - by))); d.box[1] = static_cast<float>(std::max<double>(seen_[1], std::floor(y0 - by)));
  d.box[2] = static_cast<float>(std::min<double>(seen_[2], std::ceil(x1 + by))); d.box[3] = static_cast<float>(std::min<double>(seen_[3], std::ceil(y1 + by)));
}

void Mesh::edges(const Flat& f, uint32_t id) {
  const size_t from = pieces.size();
  const Draw& d = draws[id];
  const auto edge = [&](const float* a, const float* b) {
    // flat ones cover nothing, and neither does what is above, below or to the right of all there is to see
    const float y0 = d.m[1] * a[0] + d.m[3] * a[1] + d.at[1], y1 = d.m[1] * b[0] + d.m[3] * b[1] + d.at[1];
    if (y0 == y1 || std::max(y0, y1) <= d.box[1] || std::min(y0, y1) >= d.box[3]) return;
    pieces.push_back({a[0], a[1], b[0], b[1], 0, 0, id});
  };
  for (const Sub& s : f.subs) {
    if (s.to - s.from < 2) continue;
    const float* p = &f.points[s.from * 2];
    const size_t n = s.to - s.from;
    for (size_t k = 0; k + 1 < n; k++) edge(p + k * 2, p + k * 2 + 2);
    edge(p + (n - 1) * 2, p);
  }
  step(Quad::edge, from, pieces.size() - from);
}

/// One unbroken piece of a line. Each part of it is as long as it is, and a little longer where it turns, which its round end fills
void Mesh::run(const float* p, size_t n, bool closed, double half, int cap, uint32_t id) {
  const float r = static_cast<float>(half);
  if (n == 1 || (n == 2 && p[0] == p[2] && p[1] == p[3])) { if (cap == 0) pieces.push_back({p[0], p[1], p[0], p[1], r, r, id}); return; }
  const size_t parts = closed ? n : n - 1;
  const auto way = [&](size_t k, float& x, float& y) { const size_t a = k % n, b = (k + 1) % n; const float dx = p[b * 2] - p[a * 2], dy = p[b * 2 + 1] - p[a * 2 + 1], l = std::sqrt(dx * dx + dy * dy); x = l > 0 ? dx / l : 0; y = l > 0 ? dy / l : 0; };
  // half of what is missing outside where two of them meet
  const auto gap = [&](size_t a, size_t b) { float ax, ay, bx, by; way(a, ax, ay); way(b, bx, by); const float c = ax * bx + ay * by; if ((ax == 0 && ay == 0) || (bx == 0 && by == 0) || c <= 0) return r; const float s = std::fabs(ax * by - ay * bx); return std::min(r, r * s / (1 + c)); };
  float x0 = p[0], y0 = p[1], xn = p[(n - 1) * 2], yn = p[(n - 1) * 2 + 1];
  if (!closed && cap == 2) { float x, y; way(0, x, y); x0 -= x * r; y0 -= y * r; way(n - 2, x, y); xn += x * r; yn += y * r; }
  for (size_t k = 0; k < parts; k++) {
    const size_t b = (k + 1) % n;
    const bool first = !closed && k == 0, last = !closed && k + 1 == parts;
    pieces.push_back({first ? x0 : p[k * 2], first ? y0 : p[k * 2 + 1], last ? xn : p[b * 2], last ? yn : p[b * 2 + 1], first ? (cap == 0 ? r : -1) : gap(k ? k - 1 : parts - 1, k), last ? (cap == 0 ? r : -1) : gap(k, (k + 1) % parts), id});
  }
}

void Mesh::stroke(const Flat& f, double half, int cap, const std::vector<float>& dash, double phase, uint32_t id) {
  const size_t from = pieces.size();
  double all = 0;
  for (const float v : dash) all += v;
  for (const Sub& s : f.subs) {
    const float* p = &f.points[s.from * 2];
    size_t n = s.to - s.from;
    bool closed = s.closed;
    // the last point is the first one again: the way back is no part of its own
    if (closed && n > 1 && p[0] == p[(n - 1) * 2] && p[1] == p[(n - 1) * 2 + 1]) n--;
    if (n < 2) closed = false;
    if (dash.empty() || all <= 0) { run(p, n, closed, half, cap, id); continue; }
    size_t k = 0;
    bool on = true;
    double left, lead = std::fmod(phase, dash.size() % 2 ? all * 2 : all);
    if (lead < 0) lead += dash.size() % 2 ? all * 2 : all;
    while (lead >= dash[k] && (lead > 0 || dash[k] == 0)) { lead -= dash[k]; k = (k + 1) % dash.size(); on = !on; if (lead <= 0 && dash[k] > 0) break; }
    left = dash[k] - lead;
    line_.clear();
    if (on) { line_.push_back(p[0]); line_.push_back(p[1]); }
    size_t made = 0;
    for (size_t i = 0; i < (closed ? n : n - 1); i++) {
      const float *a = p + i * 2, *b = p + ((i + 1) % n) * 2;
      const double dx = b[0] - a[0], dy = b[1] - a[1], l = hypot(dx, dy);
      double at = 0;
      while (l - at > left && made < 20000) {
        at += left;
        const float x = static_cast<float>(a[0] + dx * at / l), y = static_cast<float>(a[1] + dy * at / l);
        if (on) {
          line_.push_back(x); line_.push_back(y);
          // one of no length is a dot, or with other ends a dash that faces along the line
          if (dash[k] == 0 && cap == 2) { const float e = static_cast<float>(1e-3); line_[line_.size() - 2] += static_cast<float>(dx / l) * e; line_.back() += static_cast<float>(dy / l) * e; }
          run(line_.data(), line_.size() / 2, false, half, cap, id); made++; line_.clear();
        } else { line_.assign({x, y}); }
        k = (k + 1) % dash.size(); on = !on; left = dash[k];
      }
      left -= l - at;
      if (on) { line_.push_back(b[0]); line_.push_back(b[1]); }
    }
    if (on && line_.size() >= 4) run(line_.data(), line_.size() / 2, false, half, cap, id);
  }
  step(Quad::line, from, pieces.size() - from);
}

/// What is inside an outline and in the clip it is `under`, kept in `slot`
void Mesh::clip(const std::vector<int32_t>& ops, size_t at, int32_t slot, int32_t under) {
  Cells c{ops.data() + at};
  const size_t path = static_cast<size_t>(c.cell());
  const uint32_t rule = static_cast<uint32_t>(c.cell()), id = static_cast<uint32_t>(draws.size());
  const Mat m = times(view_, c.matrix());
  Draw& d = draw(Quad::clip);
  d.clip = under; d.slot = static_cast<uint32_t>(slot); d.rule = rule;
  const Flat* f = flat(path, m);
  if (f) place(d, *f, m, 0);
  // nothing in it: nothing shows
  if (!f || d.box[2] <= d.box[0] || d.box[3] <= d.box[1]) { draws.pop_back(); seen_ = {}; return; }
  seen_ = {d.box[0], d.box[1], d.box[2], d.box[3]};
  edges(*f, id);
  step(Quad::clip, id, 1);
}

void Mesh::build(const std::vector<int32_t>& ops, const Mat& view, double width, double height) {
  view_ = view; seen_ = {0, 0, static_cast<float>(width), static_cast<float>(height)};
  pieces.clear(); draws.clear(); steps.clear(); open_.clear(); clips_.clear();
  clip_ = -1; saves_ = 0; into_ = 0;
  const auto box = [&](Draw& d, const float* b) {
    double x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const double x : {b[0], b[0] + b[2]}) for (const double y : {b[1], b[1] + b[3]}) { const double p = view[0] * x + view[2] * y + view[4], q = view[1] * x + view[3] * y + view[5]; x0 = std::min(x0, p); x1 = std::max(x1, p); y0 = std::min(y0, q); y1 = std::max(y1, q); }
    d.box[0] = static_cast<float>(std::max<double>(seen_[0], std::floor(x0))); d.box[1] = static_cast<float>(std::max<double>(seen_[1], std::floor(y0)));
    d.box[2] = static_cast<float>(std::min<double>(seen_[2], std::ceil(x1))); d.box[3] = static_cast<float>(std::min<double>(seen_[3], std::ceil(y1)));
  };
  const auto empty = [](const Draw& d) { return !(d.box[2] > d.box[0] && d.box[3] > d.box[1]); };
  Cells c{ops.data()};
  /// a paint's cells, into what draws it
  const auto paint = [&](Draw& d, const Mat& m, float alpha) {
    if (c.cell() == 0) { for (float& v : d.color) v = c.f(); d.color[3] *= alpha; c.cell(); return true; }
    const size_t id = static_cast<size_t>(c.cell());
    const float x = c.f(), y = c.f(), w = c.f(), h = c.f();
    const Mat to = times(m, {w, 0, 0, h, x, y});
    const double det = to[0] * to[3] - to[1] * to[2];
    if (id >= gradients_.size() || std::fabs(det) < 1e-9) return false;
    const Gradient& g = gradients_[id];
    const double back[6] = {to[3] / det, -to[1] / det, -to[2] / det, to[0] / det, (to[2] * to[5] - to[3] * to[4]) / det, (to[1] * to[4] - to[0] * to[5]) / det};
    for (size_t k = 0; k < 4; k++) { d.unit[k] = static_cast<float>(back[k]); d.axis[k] = g.axis[k]; }
    d.unitAt[0] = static_cast<float>(back[4]); d.unitAt[1] = static_cast<float>(back[5]);
    d.gradient = g.kind; d.stop = g.stop; d.stops = g.stops; d.color[3] = alpha;
    return true;
  };

  for (;;) {
    const Op op = static_cast<Op>(c.cell());
    switch (op) {
      case Op::save: open_.push_back({false, clips_.size(), clip_, into_, 0, seen_}); saves_++; break;
      case Op::layer: {
        const float alpha = c.f();
        const uint32_t blend = static_cast<uint32_t>(c.cell());
        float b[4];
        for (float& v : b) v = c.f();
        // ponytail: four layers in one another; a fifth is drawn straight into the fourth. More when a character needs it
        const uint32_t to = std::min<uint32_t>(into_ + 1, layers);
        open_.push_back({true, clips_.size(), clip_, into_, draws.size(), seen_});
        Draw& d = draw(Quad::begin);
        box(d, b);
        d.color[3] = alpha; d.blend = blend; d.layer = to;
        if (!empty(d) && to != into_) step(Quad::begin, draws.size() - 1, 1);
        // what clips the layer does so when it is laid down, not twice
        into_ = to; clip_ = -1;
        break;
      }
      case Op::restore: {
        const Level l = open_.back();
        open_.pop_back();
        clip_ = l.clip; into_ = l.into; clips_.resize(l.clips); seen_ = l.seen;
        if (!l.layer) saves_--;
        // clips further in needed the place of this one: all of it again
        if (clip_ >= 0 && owner_[clip_] != l.clips) {
          size_t from = 0;
          for (const Level& o : open_) if (o.layer) from = o.clips;
          for (size_t k = from; k < l.clips; k++) clip(ops, clips_[k], clip_, k == from ? -1 : clip_);
          owner_[clip_] = l.clips; seen_ = l.seen;
        }
        if (l.layer && draws[l.draw].layer != l.into) {
          Draw d = draws[l.draw];
          if (empty(d)) break;
          d.kind = static_cast<uint32_t>(Quad::end); d.clip = clip_; d.into = into_;
          draws.push_back(d);
          step(Quad::end, draws.size() - 1, 1);
        }
        break;
      }
      case Op::clip: {
        const size_t at = static_cast<size_t>(c.at - ops.data());
        c.at += 8;
        clips_.push_back(at);
        const int32_t slot = (saves_ - 1) % clips;
        clip(ops, at, slot, clip_);
        clip_ = slot; owner_[slot] = clips_.size();
        break;
      }
      case Op::fill: case Op::stroke: {
        const size_t path = static_cast<size_t>(c.cell());
        const Mat m = times(view, c.matrix());
        const float alpha = c.f();
        const uint32_t id = static_cast<uint32_t>(draws.size());
        Draw& d = draw(Quad::paint);
        d.blend = static_cast<uint32_t>(c.cell());
        const bool can = paint(d, m, alpha);
        double width = 0, phase = 0;
        int cap = 0;
        dashes_.clear();
        if (op == Op::stroke) { width = c.f(); cap = c.cell(); phase = c.f(); for (int n = c.cell(); n; n--) dashes_.push_back(c.f()); }
        const Flat* f = can ? flat(path, m) : nullptr;
        if (!f) { draws.pop_back(); break; }
        place(d, *f, m, width / 2);
        d.rule = op == Op::stroke ? 2 : 0;
        if (empty(d) || d.color[3] <= 0) { draws.pop_back(); break; }
        if (op == Op::stroke) stroke(*f, width / 2, cap, dashes_, phase, id); else edges(*f, id);
        step(Quad::paint, id, 1);
        break;
      }
      case Op::rect: {
        float b[4];
        for (float& v : b) v = c.f();
        Draw& d = draw(Quad::paint);
        paint(d, same, 1);
        box(d, b);
        step(Quad::paint, draws.size() - 1, 1);
        break;
      }
      default: return;
    }
  }
}

}  // namespace blooby
