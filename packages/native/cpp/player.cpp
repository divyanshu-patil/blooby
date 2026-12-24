#include "player.hpp"

#include <cstdio>
#include <mutex>
#include <utility>
#include <unordered_map>

namespace blooby {
namespace {

std::string text(double v) { char b[32]; std::snprintf(b, sizeof b, "%.12g", v); return b; }
double number(const std::string& s) { char* end = nullptr; const double v = std::strtod(s.c_str(), &end); return end == s.c_str() ? 0 : v; }
/// its clips go round, or it has none and stays as it is
bool loops(const Doc& d, const State& s) { return std::all_of(s.clips.begin(), s.clips.end(), [&](int c) { return d.clips[static_cast<size_t>(c)].loop; }); }

}  // namespace

std::vector<Ask> readAsks(const std::string& all) {
  std::vector<Ask> out;
  for (size_t at = 0; at < all.size();) {
    const size_t end = std::min(all.find('\x1e', at), all.size());
    std::string part[5];
    for (size_t k = 0, from = at; k < 5 && from <= end; k++) { const size_t to = std::min(all.find('\x1f', from), end); part[k] = all.substr(from, to - from); from = to + 1; }
    out.push_back({part[0], part[1], part[2], number(part[3]), number(part[4])});
    at = end + 1;
  }
  return out;
}

Player::Player(std::shared_ptr<const Doc> doc) : d_(std::move(doc)), it_(d_), scene_(*d_), w_(d_->w), h_(d_->h) { it_.tick(0); }

const std::string& Player::state() const { static const std::string none; return d_->layers.empty() ? none : d_->layers[0].states[static_cast<size_t>(it_.layers[0].s)].name; }

/// From the first moment: what it was told to begin with, and nothing else
void Player::begin(const std::string& state) {
  const auto cols = it_.cols;
  const Pointer ptr = it_.ptr;
  it_.start(state);
  it_.cols = cols; it_.ptr = ptr;
  for (const Ask& a : asks_) if (a.op == "number" || a.op == "text" || a.op == "point") apply(a, true);
  it_.tick(0);
  held_ = {}; ended_ = false; last_ = -1; dirty_ = true;
}

void Player::setup(const std::vector<Ask>& asks) {
  const auto was = std::move(asks_);
  asks_ = asks;
  if (!begun_) {
    begun_ = true;
    for (const Ask& a : asks_) if (a.op == "state") first_ = a.text; else if (a.op != "number" && a.op != "text" && a.op != "point") apply(a, true);
    begin(first_);
    if (still()) poke();
    collect();
    return;
  }
  for (const Ask& a : asks_) if (std::find(was.begin(), was.end(), a) == was.end()) call(a);
}

bool Player::call(const Ask& a) { const bool ok = apply(a, false); collect(); return ok; }

bool Player::apply(const Ask& a, bool first) {
  const auto done = [&](bool ok) { if (!first) turn(); return ok; };
  // what is asked for by name has to be there
  if (a.op == "number") return done(it_.set(a.name, a.x, first));
  if (a.op == "text") return done(it_.set(a.name, a.text, first));
  if (a.op == "point") return done(it_.point(a.name, a.x, a.y, first));
  if (a.op == "go") return done(it_.go(a.text, a.x >= 0 ? &a.x : nullptr));
  if (a.op == "state") { first_ = a.text; return a.text.empty() || a.text == state() || done(it_.go(a.text)); }
  if (a.op == "color") { Color c; const bool ok = readColor(a.text, c) && it_.recolor(a.name, c); if (ok && !first) { it_.tick(0); dirty_ = true; } return ok; }
  if (a.op == "pointer") {
    Pointer& p = it_.ptr;
    if (a.name == "follow") { p.follow = a.x != 0; if (!p.follow) it_.point("look", 0, 0); }
    else if (a.name == "touch") { p.touch = a.x != 0; if (!p.touch) it_.drop(); }
    else if (a.name == "sensitivity" && a.x > 0) p.sensitivity = a.x; else if (a.name == "amount") p.amount = a.x; else if (a.name == "smooth") p.smooth = a.x; else if (a.name == "near") p.near = a.x;
    else return false;
    if (!first) poke();
    return true;
  }
  if (a.op == "play" || a.op == "pause" || a.op == "playing") {
    playing_ = a.op == "play" || (a.op == "playing" && a.x != 0);
    if (a.op == "play" && ended_) begin(state());   // it had come to its end: once more
    last_ = -1;
    if (!first) poke();
    return true;
  }
  if (a.op == "stop") { playing_ = false; begin(first_); return true; }
  if (a.op == "seek") { seek(a.x, a.text); return true; }
  if (a.op == "progress") { const std::string s = a.text.empty() ? state() : a.text; seek(unit(a.x) * lengthOf(s), s); return true; }
  if (a.op == "speed") { speed_ = std::max(0.0, a.x); return true; }
  if (a.op == "loop") { loop_ = static_cast<int>(a.x); return true; }
  if (a.op == "fps") { fps_ = std::max(0.0, a.x); return true; }
  if (a.op == "fit") { fit_ = a.text == "cover" ? Fit::cover : a.text == "fill" ? Fit::fill : Fit::contain; redraw(); return true; }
  if (a.op == "overflow") { hides_ = a.text == "hidden"; redraw(); return true; }
  if (a.op == "motion") { motion_ = a.text == "always" ? Motion::always : a.text == "never" ? Motion::never : Motion::system; if (!first) poke(); return true; }
  if (a.op == "background") { ownBg_ = a.text.empty(); hasBg_ = readColor(a.text, bg_); dirty_ = true; return ownBg_ || hasBg_ || a.text == "none"; }
  return false;
}

double Player::lengthOf(const std::string& name) const {
  for (const auto& l : d_->layers) for (const auto& s : l.states) if (s.name == name) return s.stay != 0 ? s.stay : s.ms;
  return 0;
}

/// In the same steps as the web player, so the same moment is the same picture on both
void Player::seek(double ms, const std::string& state) {
  playing_ = false;
  begin(state.empty() ? first_ : state);
  ms = std::min(ms, 600000.0);
  for (double t = 0; t < ms - 1e-6;) { const double step = std::min(1000.0 / 60, ms - t); it_.tick(step); t += step; }
  it_.events.clear(); it_.tick(0);
}

void Player::setStill(bool less) { if (system_ == less) return; system_ = less; last_ = -1; poke(); collect(); }

/// Less motion was asked for: it is shown where each thing ends, and not on the way there
void Player::poke() { dirty_ = true; if (still() && playing_) it_.settle(); }
/// What was asked for takes effect now, not a frame later: whoever asks next gets the new state
void Player::turn() { if (!still() && playing_) it_.tick(0.001); poke(); }

void Player::step(double dt) {
  // the first layer is what it is doing: its rounds are told, and once is enough when it was asked to go round once
  const State* s = it_.layers.empty() ? nullptr : &d_->layers[0].states[static_cast<size_t>(it_.layers[0].s)];
  if (!s || s->clips.empty() || s->ms <= 0) { it_.tick(dt); return; }
  auto& l = it_.layers[0];
  const bool round = loops(*d_, *s);
  const double since = it_.t - l.at;
  // it stays at the end of its round, and goes on breathing, blinking and looking about
  const bool last = loop_ == 0 && round && since + dt >= s->ms;
  if (last) l.at = it_.t + dt - s->ms;
  const double at = l.at;
  it_.tick(dt);
  const double far = it_.t - at;
  if (last) { if (!ended_) tell("complete", s->name, ""); ended_ = true; }
  else if (round) { if (l.at == at && std::floor(far / s->ms) > std::floor(since / s->ms)) tell("loop", s->name, text(std::floor(far / s->ms))); }
  else if (since < s->ms && far >= s->ms) {
    tell("complete", s->name, "");
    if (l.at != at) return;   // it went on to something else by itself
    if (loop_ == 1) it_.go(s->name); else ended_ = true;
  }
}

bool Player::frame(double ms) {
  if (running()) {
    const double gone = last_ < 0 ? 16 : ms - last_;
    // a little early is on time: screens do not tick evenly
    if (fps_ > 0 && last_ >= 0 && gone < 1000 / fps_ - 2) return false;
    last_ = ms;
    step(std::min(50.0, std::max(0.0, gone)) * speed_);
    dirty_ = true;
    collect();
  }
  return refresh();
}

bool Player::refresh() {
  if (!dirty_) return false;
  dirty_ = false;
  const bool again = std::exchange(force_, false);
  return scene_.build(it_, ownBg_ ? (d_->hasBg ? &d_->bg : nullptr) : hasBg_ ? &bg_ : nullptr) || again;
}

void Player::resize(double w, double h) { if (w == w_ && h == h_) return; w_ = w; h_ = h; redraw(); }

Mat Player::view() const {
  const double kx = w_ / d_->w, ky = h_ / d_->h, k = fit_ == Fit::cover ? std::max(kx, ky) : std::min(kx, ky);
  if (fit_ == Fit::fill) return {kx, 0, 0, ky, 0, 0};
  return {k, 0, 0, k, (w_ - d_->w * k) / 2, (h_ - d_->h * k) / 2};
}
std::array<double, 4> Player::reach() const {
  const Mat m = view();
  const auto& a = scene_.reach();
  if (hides_ || a.none()) return {0, 0, w_, h_};
  const double x0 = std::min(0.0, m[0] * a.x0 + m[4]), y0 = std::min(0.0, m[3] * a.y0 + m[5]), x1 = std::max(w_, m[0] * a.x1 + m[4]), y1 = std::max(h_, m[3] * a.y1 + m[5]);
  return {x0, y0, x1 - x0, y1 - y0};
}
std::array<double, 2> Player::inside(double x, double y) const { const Mat m = view(); return {m[0] != 0 ? (x - m[4]) / m[0] : 0, m[3] != 0 ? (y - m[5]) / m[3] : 0}; }

void Player::over(bool now) { if (now == over_) return; over_ = now; if (d_->input("hover") >= 0) { it_.set("hover", now ? 1.0 : 0.0); poke(); } }

bool Player::down(double x, double y) {
  const auto p = inside(x, y);
  move(x, y);
  if (!it_.ptr.touch) return false;
  over(it_.hit(p[0], p[1], Instance::Wants::any) >= 0);
  const int g = it_.hit(p[0], p[1], Instance::Wants::grab), t = it_.hit(p[0], p[1], Instance::Wants::tap);
  if (g >= 0) { held_ = {true, p[0], p[1], g}; it_.drag(g, 0, 0); }
  if (t >= 0) { const Part& q = d_->parts[static_cast<size_t>(t)]; it_.set(q.tap, 1.0); tell("tap", q.id, ""); }
  if (over_ && d_->input("press") >= 0) it_.set("press", 1.0);
  poke(); collect();
  return g >= 0;
}

void Player::move(double x, double y) {
  if (held_.on) { const auto p = inside(x, y); it_.drag(held_.part, p[0] - held_.x, p[1] - held_.y); poke(); collect(); return; }
  if (!still()) it_.lookAt(x - w_ / 2, y - h_ / 2, w_, std::max(260.0, w_ * 1.2));
}

void Player::up() {
  held_ = {}; it_.drop();
  if (d_->input("press") >= 0) it_.set("press", 0.0);
  over(false);
  if (it_.ptr.follow) it_.point("look", 0, 0);
  poke(); collect();
}

void Player::collect() {
  for (const Event& e : it_.events) {
    const Layer& l = d_->layers[static_cast<size_t>(e.layer)];
    const State& s = l.states[static_cast<size_t>(e.state_)];
    if (e.kind == Event::state && e.layer == 0) ended_ = false;
    if (e.kind == Event::state) tell("state", s.name, l.name); else tell("event", s.emit, "");
  }
  it_.events.clear();
}

void Player::drain(const Told& told) {
  if (told_.empty()) return;
  const auto all = std::move(told_);
  told_.clear();
  for (const auto& [type, name, detail] : all) told(type.c_str(), name, detail);
}

std::string Player::about() const {
  const Doc& d = *d_;
  std::string out = d.name + '\x1f' + text(d.w) + '\x1f' + text(d.h);
  for (const auto& l : d.layers) for (const auto& s : l.states) out += "\x1estate\x1f" + s.name + '\x1f' + l.name + '\x1f' + text(s.stay != 0 ? s.stay : s.ms) + '\x1f' + (loops(d, s) ? "1" : "0");
  for (const auto& i : d.in) {
    out += "\x1einput\x1f" + i.name + '\x1f' + (i.type == Input::number ? "number" : i.type == Input::boolean ? "boolean" : i.type == Input::choice ? "choice" : "trigger") + '\x1f' + text(i.min) + '\x1f' + text(i.max);
    for (const auto& o : i.options) out += '\x1f' + o;
  }
  for (const auto& [n, i] : d.names) out += "\x1e" "color\x1f" + n;
  return out;
}

// ---------------------------------------------------------------------------

namespace {
std::mutex lock;
std::unordered_map<std::string, std::weak_ptr<const Doc>>& shelf() { static auto* all = new std::unordered_map<std::string, std::weak_ptr<const Doc>>(); return *all; }
}  // namespace

std::shared_ptr<const Doc> Library::find(const std::string& uri) {
  const std::lock_guard hold(lock);
  const auto i = shelf().find(uri);
  return i == shelf().end() ? nullptr : i->second.lock();
}

Loaded Library::load(const std::string& uri, const uint8_t* bytes, size_t size) {
  Loaded got = blooby::load(bytes, size);
  if (!got.doc) return got;
  const std::lock_guard hold(lock);
  std::erase_if(shelf(), [](const auto& x) { return x.second.expired(); });
  shelf()[uri] = got.doc;
  return got;
}

}  // namespace blooby
