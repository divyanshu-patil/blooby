#include "doc.hpp"

#include <zlib.h>

#include <cstring>

namespace blooby {
namespace {

struct Bad { const char* code; const char* message; };
[[noreturn]] void damaged() { throw Bad{"damaged", "This .blooby file is damaged."}; }
void need(bool ok) { if (!ok) damaged(); }

/// The reading half of binary.ts
class In {
 public:
  In(const uint8_t* at, const uint8_t* end) : at_(at), end_(end) {}
  uint8_t byte() { need(at_ < end_); return *at_++; }
  uint64_t uint() {
    uint64_t v = 0;
    for (int i = 0; i < 8; i++) { const uint8_t c = byte(); v |= static_cast<uint64_t>(c & 127) << (7 * i); if (c < 128) return v; }
    damaged();
  }
  int64_t zag() { return unzig(uint()); }
  int integer() { const int64_t v = zag(); need(v > -(1 << 30) && v < (1 << 30)); return static_cast<int>(v); }
  bool flag() { return true; }
  double num() {
    const uint64_t v = uint();
    static constexpr double by[] = {1, 100, 1e5};
    if ((v & 3) < 3) return static_cast<double>(unzig(v >> 2)) / by[v & 3];
    uint64_t bits = 0;
    for (int k = 0; k < 8; k++) bits |= static_cast<uint64_t>(byte()) << (8 * k);
    double d;
    std::memcpy(&d, &bits, 8);
    need(std::isfinite(d));
    return d;
  }
  /// how many follow. Each takes a byte at least, so a count that could not fit is a lie, and asks for no memory
  size_t count() { const uint64_t n = uint(); need(n <= static_cast<uint64_t>(end_ - at_)); return static_cast<size_t>(n); }
  std::string str() { const size_t n = count(); std::string s(reinterpret_cast<const char*>(at_), n); at_ += n; return s; }
  template <class F> void each(F f) { for (size_t n = count(); n; n--) f(); }
  template <class F> auto list(F f) { std::vector<decltype(f())> out; const size_t n = count(); out.reserve(n); for (size_t i = 0; i < n; i++) out.push_back(f()); return out; }
  std::vector<double> nums() { return list([&] { return num(); }); }
  std::vector<int> ints() { return list([&] { return integer(); }); }
  /// a list that has to have so many, or up to so many, numbers
  template <size_t N> std::array<double, N> fixed(size_t least = N) { std::array<double, N> a{}; const size_t n = count(); need(n >= least && n <= N); for (size_t i = 0; i < n; i++) a[i] = num(); return a; }
  Mat mat() { Mat m; for (double& v : m) v = num(); return m; }
  std::vector<double> points() {
    const uint64_t head = uint(), n = head >> 1;
    need(n <= static_cast<uint64_t>(end_ - at_) && n <= schema::maxPoints && n % 2 == 0);
    std::vector<double> out(static_cast<size_t>(n));
    if (head & 1) { for (double& v : out) v = num(); return out; }
    int64_t x = 0, y = 0;
    for (size_t i = 0; i < out.size(); i += 2) { x += zag(); y += zag(); need(std::llabs(x) < (1LL << 40) && std::llabs(y) < (1LL << 40)); out[i] = static_cast<double>(x) / 100; out[i + 1] = static_cast<double>(y) / 100; }
    return out;
  }
  Outline outline() { Outline o; o.closed = uint() != 0; o.xy = points(); need(o.xy.size() >= 2 && (o.xy.size() - 2) % 6 == 0); return o; }
  Outlines outlines() { return list([&] { return outline(); }); }
  Path path() {
    Path p;
    size_t takes = 0;
    each([&] { const uint8_t v = byte(); need(v <= closePath && (v == moveTo || !p.verbs.empty())); takes += v == curveTo ? 6 : v == closePath ? 0 : 2; p.verbs.push_back(v); });
    p.xy = points();
    need(p.xy.size() == takes);
    return p;
  }
  Color color() { Color c; c.r = byte(); c.g = byte(); c.b = byte(); c.a = byte() / 255.0; return c; }
  Ease ease() { Ease e; const uint64_t k = uint(); need(k <= static_cast<uint64_t>(schema::Ease::curve)); e.kind = static_cast<schema::Ease>(k); if (e.kind == schema::Ease::curve) for (double& v : e.curve) v = num(); return e; }
  Mix mix() {
    Mix m;
    m.ms = num(); m.ease = ease(); m.after = num();
    m.own = list([&] { OwnMix o; o.channel = integer(); o.ms = num(); o.ease = ease(); o.after = num(); return o; });
    return m;
  }
  Test test() { Test t; t.input = integer(); t.op = integer(); t.value = num(); return t; }
  Bound bound() { need(count() == 7); Bound b; b.part = index(); b.back = mat(); return b; }
  /// a part's number that was kept among numbers
  int index() { return asIndex(num()); }
  static int asIndex(double v) { need(v == std::floor(v) && std::fabs(v) < 1e9); return static_cast<int>(v); }
  /// fields until 0: f is told which, and what it leaves unread is passed over
  template <class F> void record(F f) {
    for (uint64_t id = uint(); id; id = uint()) {
      const size_t n = count();
      const uint8_t *next = at_ + n, *all = end_;
      end_ = next;
      f(static_cast<uint32_t>(std::min<uint64_t>(id, UINT32_MAX)));
      at_ = next; end_ = all;
    }
  }

 private:
  static int64_t unzig(uint64_t v) { return v & 1 ? -static_cast<int64_t>((v + 1) >> 1) : static_cast<int64_t>(v >> 1); }
  const uint8_t *at_, *end_;
};

Part readPart(In& in) {
  Part q;
  namespace F = schema::part;
  in.record([&](uint32_t id) {
    switch (id) {
      case F::id: q.id = in.str(); break;
      case F::p: q.p = in.integer(); break;
      case F::at: { const auto a = in.fixed<2>(); q.x = a[0]; q.y = a[1]; break; }
      case F::pv: { const auto a = in.fixed<2>(); q.px = a[0]; q.py = a[1]; break; }
      case F::rot: q.rot = in.num(); break;
      case F::s: { const auto a = in.fixed<2>(); q.sx = a[0]; q.sy = a[1]; break; }
      case F::o: q.o = in.num(); break;
      case F::lift: q.lift = in.num(); break;
      case F::w: q.w = in.integer(); break;
      case F::d: q.path = in.path(); q.drawn = q.still = true; break;
      case F::v: q.v = in.list([&] { return in.outlines(); }); q.drawn = !q.v.empty(); break;
      case F::c: q.cut = in.outlines(); break;
      case F::box: q.box = in.fixed<4>(); q.boxed = true; break;
      case F::len: q.len = in.num(); break;
      case F::tip: q.tip = in.fixed<2>(); break;
      case F::hose: { const auto a = in.fixed<8>(5); q.hose = {In::asIndex(a[0]), a[1], a[2], a[3], a[4], a[5], a[6], a[7]}; q.drawn = true; break; }
      case F::pins: q.pins = in.list([&] { return in.fixed<2>(); }); break;
      case F::pin: need(in.count() == 7); q.pin = in.index(); q.pinBack = in.mat(); break;
      case F::on: q.on = in.bound(); break;
      case F::look: q.look = in.fixed<3>(2); q.looks = true; break;
      case F::lag: q.lag = in.fixed<3>(2); q.lags = true; break;
      case F::swing: q.swing = in.fixed<4>(2); q.swings = true; break;
      case F::move: q.move = in.list([&] { return in.fixed<4>(); }); break;
      case F::late: q.late = in.flag(); break;
      case F::limit: q.limit = in.list([&] { return in.fixed<3>(); }); break;
      case F::drive: q.drive = in.list([&] { Drive d; d.input = in.integer(); d.slot = in.integer(); d.values = in.nums(); need(d.values.size() > 1); return d; }); break;
      case F::blink: { const auto a = in.nums(); need(a.size() % 2 == 0); for (size_t i = 0; i < a.size(); i += 2) q.blink.emplace_back(In::asIndex(a[i]), a[i + 1]); break; }
      case F::aim: need(in.count() == 2); q.aim = in.index(); q.aimed = in.num(); break;
      case F::copy: q.copy = in.list([&] { Copy c; c.part = in.integer(); c.slot = in.integer(); c.much = in.num(); return c; }); break;
      case F::ik: { const auto a = in.fixed<6>(); q.ik = {In::asIndex(a[0]), a[1], a[2], a[3], a[4], a[5] != 0}; break; }
      case F::chain: q.chain = in.list([&] { const auto a = in.fixed<3>(); return Part::Bone{In::asIndex(a[0]), a[1], a[2]}; }); break;
      case F::mix: q.mix = in.num(); break;
      case F::skin: q.skin = in.list([&] { return in.bound(); }); break;
      case F::sw: q.sw = in.list([&] { return in.list([&] { return in.nums(); }); }); break;
      case F::sg: q.sg = in.list([&] { return in.list([&] { return in.nums(); }); }); break;
      case F::held: q.held = in.nums(); break;
      case F::tap: q.tap = in.str(); q.taps = true; break;
      case F::grab: q.grab = in.num(); q.grabs = true; break;
      case F::show: q.show = in.test(); q.shows = true; break;
      case F::f: q.f = in.ints(); break;
      case F::l: q.l = in.ints(); break;
      case F::lw: q.lw = in.num(); break;
      case F::cap: { const auto k = in.uint(); need(k <= static_cast<uint64_t>(Cap::square)); q.cap = static_cast<Cap>(k); break; }
      case F::dash: q.dash = in.nums(); break;
      case F::trim: q.trim = in.flag(); break;
      case F::blend: { const auto k = in.uint(); need(k <= static_cast<uint64_t>(Blend::luminosity)); q.blend = static_cast<Blend>(k); break; }
      case F::cut: q.cutBy = in.integer(); break;
      case F::mask: q.mask = in.integer(); break;
      case F::st: { q.sticker = true; q.border = in.num(); const auto c = in.list([&] { return in.color(); }); need(c.size() == 1 || c.size() == 2); q.borderColor = c[0]; if (c.size() > 1) { q.edge = true; q.edgeColor = c[1]; } break; }
      case F::ov: q.ov = in.list([&] { Over o; o.color = in.integer(); o.line = in.integer() != 0; return o; }); break;
      case F::z: { const auto a = in.fixed<2>(); q.z = a[0]; q.ztie = a[1]; break; }
      default: break;
    }
  });
  return q;
}

Input readInput(In& in) {
  Input q;
  namespace F = schema::input;
  in.record([&](uint32_t id) {
    switch (id) {
      case F::n: q.name = in.str(); break;
      case F::t: { const auto k = in.uint(); need(k <= Input::trigger); q.type = static_cast<Input::Type>(k); break; }
      case F::a: q.min = in.num(); break;
      case F::b: q.max = in.num(); break;
      case F::v: q.value = in.num(); break;
      case F::k: { const auto a = in.fixed<2>(); q.k = a[0]; q.c = a[1]; break; }
      case F::o: q.options = in.list([&] { return in.str(); }); break;
      default: break;
    }
  });
  return q;
}

Clip readClip(In& in) {
  Clip c;
  namespace F = schema::clip;
  in.record([&](uint32_t id) {
    switch (id) {
      case F::n: c.name = in.str(); break;
      case F::ms: c.ms = in.num(); break;
      case F::loop: c.loop = in.flag(); break;
      case F::k: c.tracks = in.list([&] { Track t; t.channel = in.integer(); t.keys = in.list([&] { Key k; k.t = in.num(); k.v = in.num(); k.ease = in.ease(); return k; }); need(!t.keys.empty()); return t; }); break;
      default: break;
    }
  });
  return c;
}

Layer readLayer(In& in) {
  Layer l;
  namespace F = schema::layer;
  const auto state = [&] {
    State s;
    namespace G = schema::state;
    in.record([&](uint32_t id) {
      switch (id) {
        case G::n: s.name = in.str(); break;
        case G::p: s.poses = in.ints(); break;
        case G::c: s.clips = in.ints(); break;
        case G::ms: s.ms = in.num(); break;
        case G::for_: s.stay = in.num(); break;
        case G::then: s.then = in.integer(); break;
        case G::mix: s.mix = in.mix(); s.mixed = true; break;
        case G::emit: s.emit = in.str(); break;
        default: break;
      }
    });
    return s;
  };
  const auto move = [&] {
    Move m;
    namespace G = schema::move;
    in.record([&](uint32_t id) {
      switch (id) {
        case G::f: m.from = in.ints(); m.any = false; break;
        case G::to: m.to = in.integer(); break;
        case G::w: m.when = in.list([&] { return in.test(); }); break;
        case G::mix: m.mix = in.mix(); m.mixed = true; break;
        default: break;
      }
    });
    return m;
  };
  in.record([&](uint32_t id) {
    if (id == F::n) l.name = in.str();
    else if (id == F::states) l.states = in.list(state);
    else if (id == F::moves) l.moves = in.list(move);
  });
  return l;
}

/// One part of the tree and all that is on it. Each part is in it once, or the drawing would never end.
int readNode(In& in, Doc& d, std::vector<uint8_t>& met, int deep) {
  const uint64_t i = in.uint();
  need(deep < static_cast<int>(schema::maxDepth) && i < d.parts.size() && !met[i]);
  met[i] = 1;
  in.each([&] { d.back[i].push_back(readNode(in, d, met, deep + 1)); });
  d.order.push_back(static_cast<int>(i));
  in.each([&] { d.front[i].push_back(readNode(in, d, met, deep + 1)); });
  return static_cast<int>(i);
}

/// Every number that is a place in some list is in that list: after this nothing needs looking at again.
void check(const Doc& d) {
  const int parts = static_cast<int>(d.parts.size()), cols = static_cast<int>(d.cols.size()), channels = static_cast<int>(d.ch.size()), inputs = static_cast<int>(d.in.size());
  const auto in = [](int v, int n) { need(v >= 0 && v < n); };
  const auto mix = [&](const Mix& m) { for (const auto& o : m.own) in(o.channel, channels); };
  const auto test = [&](const Test& t) { need(t.input >= -2 && t.input < inputs && t.op >= 0 && t.op <= 6 && (t.op != 6 || t.input >= 0)); };
  need(d.w > 0 && d.h > 0 && d.w <= 1e5 && d.h <= 1e5 && d.order.size() == d.parts.size() && inputs >= 4);
  for (const auto& [name, i] : d.names) in(i, cols);
  for (const auto& c : d.cols) need(c.kind < Paint::radial || (!c.stops.empty() && c.stops.size() < 256));
  size_t weights = 0;
  for (int i = 0; i < parts; i++) {
    const Part& q = d.parts[i];
    const int slots = 14 + q.w, nv = q.shapes(), nf = q.fills(), nl = q.l.empty() ? 0 : static_cast<int>(q.l.size()) - 1;
    const auto slot = [&](double s) { need(s == std::floor(s) && s >= 0 && s < slots); };
    // what a part hangs from has been placed before it
    need(q.p >= -1 && q.p < i && q.w >= 0 && q.w < 4096 && nv + nf + nl <= q.w);
    weights += static_cast<size_t>(slots);
    for (const auto& v : q.v) {
      need(v.size() == q.v[0].size());
      for (size_t k = 0; k < v.size(); k++) need(v[k].xy.size() == q.v[0][k].xy.size());
    }
    if (q.hose.to != -1) in(q.hose.to, parts);
    if (q.pin >= 0) { need(q.p >= 0); in(q.pin, static_cast<int>(d.parts[q.p].pins.size())); }
    if (q.on.part != -1) in(q.on.part, parts);
    for (const auto& m : q.move) slot(m[0]);
    for (const auto& m : q.limit) slot(m[0]);
    for (const auto& m : q.drive) { in(m.input, inputs); slot(m.slot); }
    for (const auto& m : q.blink) slot(m.first);
    if (q.aim != -1) in(q.aim, parts);
    for (const auto& c : q.copy) { in(c.part, parts); need(c.slot >= 0 && c.slot < 14); }
    if (q.ik.to != -1) { in(q.ik.to, parts); need(!q.chain.empty() && q.chain.size() <= 32 && q.chain[0].part == i); }
    for (const auto& c : q.chain) in(c.part, parts);
    for (const auto& b : q.skin) in(b.part, parts);
    if (!q.skin.empty()) {
      need(!q.v.empty() && q.sw.size() == q.v[0].size() && q.sg.size() == q.sw.size());
      for (size_t k = 0; k < q.sw.size(); k++) {
        need(q.sw[k].size() == (q.v[0][k].xy.size() - 2) / 6 + 1 && q.sg[k].size() == q.sw[k].size());
        for (const auto& w : q.sw[k]) need(w.size() == q.skin.size());
        for (const auto& w : q.sg[k]) need(w.size() == q.skin.size());
      }
    }
    if (!q.held.empty()) need(q.p >= 0 && q.held.size() == d.parts[q.p].skin.size());
    if (q.shows) test(q.show);
    for (int c : q.f) in(c, cols);
    for (int c : q.l) in(c, cols);
    for (double v : q.dash) need(v >= 0);
    need(q.dash.size() % 2 == 0);
    if (q.mask != -1) in(q.mask, parts);
    if (q.cutBy != -1) in(q.cutBy, parts);
    for (const auto& o : q.ov) in(o.color, static_cast<int>((o.line ? q.l : q.f).size()));
    // a mask of a mask of itself has no edge
    int up = q.mask;
    for (int n = 0; up >= 0; n++) { need(n < parts); in(up, parts); up = d.parts[up].mask; }
  }
  need(weights < schema::maxPoints);
  for (const auto& c : d.ch) { if (c.part < 0) need(c.part == -1 && c.slot <= -1 && c.slot >= -4); else { in(c.part, parts); in(c.slot, 14 + d.parts[c.part].w); } }
  for (const auto& p : d.poses) for (const auto& [c, v] : p) in(c, channels);
  for (const auto& c : d.clips) { need(c.ms >= 0); for (const auto& t : c.tracks) in(t.channel, channels); }
  for (const auto& l : d.layers) {
    const int states = static_cast<int>(l.states.size());
    need(states > 0);
    for (const auto& s : l.states) { for (int p : s.poses) in(p, static_cast<int>(d.poses.size())); for (int c : s.clips) in(c, static_cast<int>(d.clips.size())); need(s.then >= -1 && s.then < states); mix(s.mix); }
    for (const auto& m : l.moves) { in(m.to, states); for (int f : m.from) in(f, states); for (const auto& t : m.when) test(t); mix(m.mix); }
  }
}

std::shared_ptr<const Doc> read(const uint8_t* bytes, size_t size) {
  const auto u32 = [&](size_t at) { return static_cast<uint32_t>(bytes[at]) | static_cast<uint32_t>(bytes[at + 1]) << 8 | static_cast<uint32_t>(bytes[at + 2]) << 16 | static_cast<uint32_t>(bytes[at + 3]) << 24; };
  if (size < schema::header || std::memcmp(bytes, "BLBY", 4) != 0) throw Bad{"not-blooby", "This is not a .blooby file."};
  if (bytes[4] > schema::version || (u32(8) & ~schema::needs)) throw Bad{"too-new", "This .blooby file was made by a newer Blooby. Update the Blooby package, or export it again with the version of blooby this app was made with."};
  const uint32_t full = u32(12);
  if (full > schema::maxBytes) throw Bad{"too-large", "This .blooby file is too large."};
  std::vector<uint8_t> body(full ? full : 1);
  if (bytes[5] & 1) {
    uLongf got = full;
    if (size - schema::header > UINT32_MAX || uncompress(body.data(), &got, bytes + schema::header, static_cast<uLong>(size - schema::header)) != Z_OK || got != full) damaged();
  } else { need(size - schema::header == full); std::memcpy(body.data(), bytes + schema::header, full); }
  need(crc32(0, body.data(), full) == u32(16));

  auto d = std::make_shared<Doc>();
  std::vector<uint8_t> met;
  In in(body.data(), body.data() + full);
  namespace F = schema::doc;
  in.record([&](uint32_t id) {
    switch (id) {
      case F::n: d->name = in.str(); break;
      case F::w: d->w = in.num(); break;
      case F::h: d->h = in.num(); break;
      case F::bg: d->bg = in.color(); d->hasBg = true; break;
      case F::cols: d->cols = in.list([&] {
        Paint p;
        const uint64_t k = in.uint();
        need(k <= Paint::linear);
        p.kind = static_cast<Paint::Kind>(k);
        if (k == Paint::solid) p.color = in.color();
        if (k == Paint::linear) p.angle = in.num();
        if (k >= Paint::radial) p.stops = in.list([&] { return in.color(); });
        return p;
      }); break;
      case F::names: d->names = in.list([&] { auto n = in.str(); const int i = in.integer(); return std::make_pair(std::move(n), i); }); break;
      case F::parts: d->parts = in.list([&] { return readPart(in); }); need(d->parts.size() <= schema::maxParts); break;
      case F::tree: met.assign(d->parts.size(), 0); d->back.resize(met.size()); d->front.resize(met.size()); in.each([&] { d->roots.push_back(readNode(in, *d, met, 0)); }); break;
      case F::ch: d->ch = in.list([&] { Channel c; c.part = in.integer(); c.slot = in.integer(); return c; }); break;
      case F::in: d->in = in.list([&] { return readInput(in); }); break;
      case F::poses: d->poses = in.list([&] { const auto a = in.nums(); need(a.size() % 2 == 0); std::vector<std::pair<int, double>> p; for (size_t i = 0; i < a.size(); i += 2) p.emplace_back(In::asIndex(a[i]), a[i + 1]); return p; }); break;
      case F::clips: d->clips = in.list([&] { return readClip(in); }); break;
      case F::layers: d->layers = in.list([&] { return readLayer(in); }); break;
      case F::blink: d->blink.on = true; in.record([&](uint32_t k) {
        namespace G = schema::blink;
        Blink& b = d->blink;
        if (k == G::every) { const auto a = in.fixed<2>(); b.least = a[0]; b.most = a[1]; } else if (k == G::close) b.close = in.num(); else if (k == G::open) b.open = in.num(); else if (k == G::double_) b.twice = in.num();
      }); break;
      case F::ptr: in.record([&](uint32_t k) {
        namespace G = schema::pointer;
        Pointer& p = d->ptr;
        if (k == G::follow) p.follow = in.integer() != 0; else if (k == G::touch) p.touch = in.integer() != 0; else if (k == G::sensitivity) p.sensitivity = in.num(); else if (k == G::amount) p.amount = in.num(); else if (k == G::smooth) p.smooth = in.num(); else if (k == G::near) p.near = in.num();
      }); break;
      default: break;
    }
  });
  check(*d);

  // the rest can be told from what was read
  d->blinkIn = d->input("blink");
  for (const auto& c : d->ch) d->zs |= c.part >= 0 && c.slot == 12;
  for (const auto& q : d->parts) if (q.cutBy >= 0 && std::find(d->cuts.begin(), d->cuts.end(), q.cutBy) == d->cuts.end()) d->cuts.push_back(q.cutBy);
  d->blendUnder.assign(d->parts.size(), 0);
  for (size_t i = d->parts.size(); i-- > 0;) { const Part& q = d->parts[i]; if (q.p >= 0 && (q.blend != Blend::normal || d->blendUnder[i])) d->blendUnder[static_cast<size_t>(q.p)] = 1; }
  return d;
}

}  // namespace

int Doc::input(const std::string& name) const {
  for (size_t i = 0; i < in.size(); i++) if (in[i].name == name) return static_cast<int>(i);
  return -1;
}

bool readColor(const std::string& t, Color& out) {
  const size_t n = t.size();
  if (n < 4 || t[0] != '#' || (n != 4 && n != 5 && n != 7 && n != 9)) return false;
  int v[4] = {0, 0, 0, 255};
  const auto hex = [&](size_t i) { const char c = t[i]; return c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : c >= 'A' && c <= 'F' ? c - 'A' + 10 : -1; };
  for (size_t i = 1; i < n; i++) if (hex(i) < 0) return false;
  if (n < 6) for (size_t i = 1; i < n; i++) v[i - 1] = hex(i) * 17; else for (size_t i = 1; i < n; i += 2) v[(i - 1) / 2] = hex(i) * 16 + hex(i + 1);
  out = {static_cast<double>(v[0]), static_cast<double>(v[1]), static_cast<double>(v[2]), v[3] / 255.0};
  return true;
}

Loaded load(const uint8_t* bytes, size_t size) {
  try { return {read(bytes, size), "", ""}; }
  catch (const Bad& e) { return {nullptr, e.code, e.message}; }
  catch (const std::exception&) { return {nullptr, "damaged", "This .blooby file could not be read."}; }
}

}  // namespace blooby
