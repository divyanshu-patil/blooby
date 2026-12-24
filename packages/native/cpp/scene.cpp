#include "scene.hpp"

namespace blooby {
namespace {

size_t u(int i) { return static_cast<size_t>(i); }
constexpr int borderSlot = 11;
int argb(const Color& c) { const auto k = [](double v) { return static_cast<uint32_t>(std::min(255.0, std::max(0.0, jsRound(v)))); }; return static_cast<int>(k(c.a * 255) << 24 | k(c.r) << 16 | k(c.g) << 8 | k(c.b)); }

/// the farthest a curve goes along one axis, past its ends
void widen(double a, double b, double c, double d, double& lo, double& hi) {
  const auto at = [&](double t) { const double v = 1 - t, x = v * v * v * a + 3 * v * v * t * b + 3 * v * t * t * c + t * t * t * d; lo = std::min(lo, x); hi = std::max(hi, x); };
  const double p = -a + 3 * b - 3 * c + d, q = 2 * (a - 2 * b + c), r = b - a;
  const auto one = [&](double t) { if (t > 0 && t < 1) at(t); };
  if (std::fabs(p) < 1e-12) { if (std::fabs(q) > 1e-12) one(-r / q); return; }
  const double e = q * q - 4 * p * r;
  if (e >= 0) { const double s = std::sqrt(e); one((-q + s) / (2 * p)); one((-q - s) / (2 * p)); }
}

}  // namespace

Scene::Scene(const Doc& d) : d_(&d) {
  sent_.assign(d.parts.size() + d.cuts.size(), 0); boxes_.resize(d.parts.size());
  hulls_.resize(d.parts.size()); hullVersions_.assign(d.parts.size(), 0);
  cuts_.resize(d.cuts.size()); cutVersions_.assign(d.cuts.size(), 0);
}

void Scene::matrix(int i, double dy) { const Mat& m = it_->parts[u(i)].m; num(r4(m[0])); num(r4(m[1])); num(r4(m[2])); num(r4(m[3])); num(r2(m[4])); num(r2(m[5]) + dy); }

void Scene::layer(double alpha, Blend blend) {
  put(Op::layer); num(alpha); put(static_cast<int>(blend));
  open_.push_back(ops.size()); areas_.emplace_back();
  for (int k = 0; k < 4; k++) put(0);
}
void Scene::restore(bool layer) {
  put(Op::restore);
  if (!layer) return;
  const size_t at = open_.back();
  const Area a = areas_.back();
  open_.pop_back(); areas_.pop_back();
  if (a.none()) return;
  const double box[4] = {std::floor(a.x0), std::floor(a.y0), std::ceil(a.x1) - std::floor(a.x0), std::ceil(a.y1) - std::floor(a.y0)};
  for (size_t k = 0; k < 4; k++) ops[at + k] = std::bit_cast<int32_t>(static_cast<float>(box[k]));
  areas_.back().add(a.x0, a.y0); areas_.back().add(a.x1, a.y1);
}
/// Where a part is, by the points of its curves, which no curve goes past
Scene::Area Scene::areaOf(int i, double line, double dy) {
  const Part& q = d_->parts[u(i)];
  const PartState& st = it_->parts[u(i)];
  Area& h = hulls_[u(i)];
  const uint32_t version = q.still ? 1 : st.version;
  if (hullVersions_[u(i)] != version) {
    hullVersions_[u(i)] = version; h = {};
    if (q.still) for (size_t n = 0; n + 1 < q.path.xy.size(); n += 2) h.add(q.path.xy[n], q.path.xy[n + 1]);
    else for (const auto& s : st.outline) for (size_t n = 0; n < s.xy.size(); n += 2) h.add(s.xy[n], s.xy[n + 1]);
  }
  Area a;
  const Mat& m = st.m;
  // a square cap reaches a little further than half the line; and a pixel for the smoothing
  const double by = line * 0.75 * std::max(hypot(m[0], m[1]), hypot(m[2], m[3])) + 1;
  for (const double x : {h.x0, h.x1}) for (const double y : {h.y0, h.y1}) a.add(m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5] + dy, by);
  return a;
}
/// What is drawn, and seen, goes into the box of the layer it is in
void Scene::covers(int i, double line, double dy) { Area a = areaOf(i, line, dy); a.within(clip_); if (!a.none()) { areas_.back().add(a.x0, a.y0); areas_.back().add(a.x1, a.y1); } }

/// Tells the renderer an outline, if it has another one under that number
void Scene::path(int id, uint32_t version, const Outlines* lines, const Path* still) {
  if (sent_[u(id)] == version) return;
  sent_[u(id)] = version;
  const auto cell = [&](int v) { updates.push_back(v); };
  const auto coord = [&](double v) { updates.push_back(std::bit_cast<int32_t>(static_cast<float>(v))); };
  cell(static_cast<int>(Op::path)); cell(id);
  if (still) {
    cell(static_cast<int>(still->verbs.size())); for (uint8_t v : still->verbs) cell(v);
    cell(static_cast<int>(still->xy.size())); for (double v : still->xy) coord(v);
    return;
  }
  size_t verbs = 0, coords = 0;
  for (const auto& s : *lines) { verbs += 1 + (s.xy.size() - 2) / 6 + (s.closed ? 1 : 0); coords += s.xy.size(); }
  cell(static_cast<int>(verbs));
  for (const auto& s : *lines) { cell(moveTo); for (size_t n = (s.xy.size() - 2) / 6; n; n--) cell(curveTo); if (s.closed) cell(closePath); }
  cell(static_cast<int>(coords));
  for (const auto& s : *lines) for (double v : s.xy) coord(v);
}

/// What a `cut` shows: everywhere but that part's outline
void Scene::cutPath(size_t k) {
  const int i = d_->cuts[k];
  const Part& q = d_->parts[u(i)];
  const Mat& m = it_->parts[u(i)].m;
  if (q.v.empty()) scratch_ = q.cut; else it_->outlineOf(i, scratch_);
  scratch_.push_back({true, {-9999, -9999, -9999, -9999, 9999, -9999, 9999, -9999, 9999, -9999, 9999, 9999, 9999, 9999, 9999, 9999, -9999, 9999, -9999, 9999}});
  cut_.clear();
  for (size_t s = 0; s < scratch_.size(); s++) for (size_t n = 0; n < scratch_[s].xy.size(); n += 2) { double &x = scratch_[s].xy[n], &y = scratch_[s].xy[n + 1]; if (s + 1 < scratch_.size()) { const double a = r2(m[0] * x + m[2] * y + m[4]), b = r2(m[1] * x + m[3] * y + m[5]); x = a; y = b; } cut_.push_back(static_cast<float>(x)); cut_.push_back(static_cast<float>(y)); }
  if (cut_ != cuts_[k]) { cuts_[k] = cut_; cutVersions_[k]++; }
  path(static_cast<int>(d_->parts.size() + k), cutVersions_[k], &scratch_, nullptr);
}

void Scene::clip(int i) {
  const Part& q = d_->parts[u(i)];
  put(Op::clip); put(i); put(0); matrix(i);
  clip_.within(areaOf(i, 0, 0));
  if (q.mask >= 0) clip(q.mask);
}

/// Six cells, or false when there is nothing to paint with
bool Scene::paint(const Fill& f, int i) {
  if (f.kind == Fill::none) return false;
  if (f.kind == Fill::solid) { put(0); num(f.color.r / 255); num(f.color.g / 255); num(f.color.b / 255); num(f.color.a); put(argb(f.color)); return true; }
  // a gradient fills the box of the outline itself, without its line
  const PartState& st = it_->parts[u(i)];
  const Part& q = d_->parts[u(i)];
  Box& b = boxes_[u(i)];
  const uint32_t version = q.still ? 1 : st.version;
  if (b.version != version) {
    double x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    const auto line = [&](const double* p) { x0 = std::min(x0, p[0]); x1 = std::max(x1, p[0]); y0 = std::min(y0, p[1]); y1 = std::max(y1, p[1]); };
    const auto curve = [&](const double* p) { line(p + 6); widen(p[0], p[2], p[4], p[6], x0, x1); widen(p[1], p[3], p[5], p[7], y0, y1); };
    if (q.still) { const double* p = q.path.xy.data(); double from[2] = {0, 0}, seg[8]; for (uint8_t v : q.path.verbs) { if (v == closePath) continue; if (v == curveTo) { seg[0] = from[0]; seg[1] = from[1]; std::copy(p, p + 6, seg + 2); curve(seg); p += 4; } else line(p); from[0] = p[0]; from[1] = p[1]; p += 2; } }
    else for (const auto& s : st.outline) { line(s.xy.data()); for (size_t n = 0; n + 8 <= s.xy.size(); n += 6) curve(&s.xy[n]); }
    b = {version, x0, y0, x1 - x0, y1 - y0};
  }
  if (!(b.w > 0 && b.h > 0)) return false;
  put(1); put(f.which); num(b.x); num(b.y); num(b.w); num(b.h);
  return true;
}

/// How many things a part and what is on it draw, up to `most`: one alone can be see-through by itself, without a picture of its own
int Scene::draws(int i, int most) {
  const Part& q = d_->parts[u(i)];
  const PartState& st = it_->parts[u(i)];
  if (st.o <= 0) return 0;
  if (q.sticker) return most;
  int n = 0;
  if (q.drawn) { n += (!q.f.empty() && st.f.kind != Fill::none) + (!q.l.empty() && q.lw != 0 && st.l.kind != Fill::none); for (size_t k = 0; k < q.ov.size(); k++) n += r3(it_->turning(i, static_cast<int>(k))) > 0; }
  for (const auto* kids : {&it_->back[u(i)], &it_->front[u(i)]}) for (int k : *kids) { if (n >= most) return most; n += draws(k, most - n); }
  return std::min(n, most);
}

void Scene::own(int i, double alpha, Blend blend) {
  const Part& q = d_->parts[u(i)];
  const PartState& st = it_->parts[u(i)];
  if (!q.drawn || (q.f.empty() && q.l.empty())) return;
  if (q.still ? q.path.verbs.empty() : st.outline.empty()) return;
  path(i, q.still ? 1 : st.version, &st.outline, q.still ? &q.path : nullptr);
  const auto shape = [&](const Fill& f, bool line, double much, bool dashed) {
    const size_t from = ops.size();
    put(line ? Op::stroke : Op::fill); put(i); matrix(i); num(alpha * much); put(static_cast<int>(blend));
    if (!paint(f, i)) { ops.resize(from); return; }
    covers(i, line ? q.lw : 0, 0);
    if (!line) return;
    num(r3(q.lw)); put(static_cast<int>(q.cap));
    double all = 0;
    if (dashed) for (double v : st.dash) all += v;
    num(st.phase); put(all > 0 ? static_cast<int>(st.dash.size()) : 0);
    if (all > 0) for (double v : st.dash) num(v);
  };
  if (!q.f.empty()) shape(st.f, false, 1, false);
  if (!q.l.empty() && r3(q.lw) != 0) shape(st.l, true, 1, st.dashed);
  // what it is turning into, where colours cannot be mixed: drawn over it, as much as it is that already
  for (size_t k = 0; k < q.ov.size(); k++) {
    const Over& o = q.ov[k];
    const int c = (o.line ? q.l : q.f)[u(o.color)];
    const Paint& p = it_->cols[u(c)];
    const double much = r3(it_->turning(i, static_cast<int>(k)));
    if (much <= 0 || p.kind == Paint::none) continue;
    Fill f{p.kind == Paint::solid ? Fill::solid : Fill::gradient, p.color, c};
    f.color.a = f.color.a < 1 ? r3(f.color.a) : 1;
    // its line has no dashes of its own on the web either
    shape(f, o.line, much, false);
  }
}

/// A border round a part and all that is on it, as one outline
void Scene::halo(int i, bool top, int by, double extra, const Color& c, double dy) {
  const Part& q = d_->parts[u(i)];
  if (q.mask >= 0 && !top) return;
  for (int k : it_->back[u(i)]) halo(k, false, by, extra, c, dy);
  const PartState& st = it_->parts[u(i)];
  const double much = it_->P[it_->at[u(by)] + borderSlot], width = r2(q.lw + r3(extra) * 2 * much), a = st.a < 1 ? r3(st.a) : 1;
  if (q.drawn && much >= 0.01 && a > 0 && !(q.still ? q.path.verbs.empty() : st.outline.empty())) {
    path(i, q.still ? 1 : st.version, &st.outline, q.still ? &q.path : nullptr);
    const bool both = a < 1 && !q.f.empty() && width > 0;
    const Fill f{Fill::solid, c, 0};
    if (both) layer(a, Blend::normal);
    covers(i, width, dy);
    if (!q.f.empty()) { put(Op::fill); put(i); matrix(i, dy); num(both ? 1 : a); put(0); paint(f, i); }
    if (width > 0) { put(Op::stroke); put(i); matrix(i, dy); num(both ? 1 : a); put(0); paint(f, i); num(width); put(static_cast<int>(q.cap)); num(0); put(0); }
    if (both) restore(true);
  }
  for (int k : it_->front[u(i)]) halo(k, false, by, extra, c, dy);
}

void Scene::node(int i, double alpha, Blend blend) {
  const Part& q = d_->parts[u(i)];
  const PartState& st = it_->parts[u(i)];
  const double o = st.o < 1 ? r3(st.o) : 1;
  const int n = o > 0 ? draws(i, 2) : 0;
  if (!n) return;
  const bool under = d_->blendUnder[u(i)] != 0, alone = n < 2 && !under, see = o < 1 || q.blend != Blend::normal;
  const Area seen = clip_;
  bool open[4];
  int depth = 0;
  if (q.mask >= 0) { put(Op::save); clip(q.mask); open[depth++] = false; }
  // see-through or blended as one, or a picture of its own because something inside blends with only what is inside
  if ((see && !alone) || (under && q.mask >= 0)) { layer(o * alpha, q.blend); open[depth++] = true; alpha = 1; blend = Blend::normal; }
  else if (see) { alpha *= o; if (q.blend != Blend::normal) blend = q.blend; }
  if (q.cutBy >= 0) {
    const size_t k = u(static_cast<int>(std::find(d_->cuts.begin(), d_->cuts.end(), q.cutBy) - d_->cuts.begin()));
    put(Op::save); put(Op::clip); put(static_cast<int>(d_->parts.size() + k)); put(1); for (double v : same) num(v);
    open[depth++] = false;
    if (under) { layer(1, Blend::normal); open[depth++] = true; }
  }
  if (q.sticker) {
    if (q.edge) { Color c = q.edgeColor; const double a = r3(c.a); c.a = 1; if (a > 0) { layer(a, Blend::normal); halo(i, true, i, q.border + 1, c, r3(q.border * 0.55)); restore(true); } }
    halo(i, true, i, q.border, q.borderColor, 0);
  }
  for (int k : it_->back[u(i)]) node(k, alpha, blend);
  own(i, alpha, blend);
  for (int k : it_->front[u(i)]) node(k, alpha, blend);
  while (depth) restore(open[--depth]);
  clip_ = seen;
}

bool Scene::build(Instance& it, const Color* background) {
  it_ = &it;
  const Doc& d = *d_;
  areas_.assign(1, {}); clip_ = {-1e9, -1e9, 1e9, 1e9};
  std::swap(ops, last_); ops.clear();
  if (!gradients_) {
    gradients_ = true;
    for (size_t i = 0; i < d.cols.size(); i++) {
      const Paint& c = d.cols[i];
      if (c.kind < Paint::radial) continue;
      const auto cell = [&](int v) { updates.push_back(v); };
      const auto f = [&](double v) { updates.push_back(std::bit_cast<int32_t>(static_cast<float>(v))); };
      const double a = (c.angle * pi) / 180, x = std::sin(a) / 2, y = -std::cos(a) / 2;
      cell(static_cast<int>(Op::gradient)); cell(static_cast<int>(i)); cell(c.kind);
      f(r3(0.5 - x)); f(r3(0.5 - y)); f(r3(0.5 + x)); f(r3(0.5 + y));
      cell(static_cast<int>(c.stops.size()));
      for (size_t j = 0; j < c.stops.size(); j++) { const Color& s = c.stops[j]; f(r3(static_cast<double>(j) / static_cast<double>(std::max<size_t>(1, c.stops.size() - 1)))); f(s.r / 255); f(s.g / 255); f(s.b / 255); f(s.a < 1 ? r3(s.a) : 1); }
    }
  }
  // the outlines others are clipped by are needed whether or not they are drawn themselves
  for (const auto& q : d.parts) if (q.mask >= 0) { const Part& m = d.parts[u(q.mask)]; const PartState& st = it.parts[u(q.mask)]; path(q.mask, m.still ? 1 : st.version, &st.outline, m.still ? &m.path : nullptr); }
  for (size_t k = 0; k < d.cuts.size(); k++) cutPath(k);
  if (background) { put(Op::rect); num(0); num(0); num(d.w); num(d.h); paint({Fill::solid, {background->r, background->g, background->b, background->a < 1 ? r3(background->a) : 1}, 0}, 0); }
  for (int i : it.roots) node(i, 1, Blend::normal);
  put(Op::end);
  reach_ = areas_[0];
  return !updates.empty() || ops != last_;
}

}  // namespace blooby
