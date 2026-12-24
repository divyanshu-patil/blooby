#include "player.hpp"

#include <cstdio>
#include <mutex>
#include <utility>
#include <unordered_map>

namespace blooby {
namespace {

std::string text(double v) { char b[32]; std::snprintf(b, sizeof b, "%.12g", v); return b; }
double number(const std::string& s) { char* end = nullptr; const double v = std::strtod(s.c_str(), &end); return end == s.c_str() ? 0 : v; }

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
  held_ = {}; ended_ = again_ = false; rounds_ = 0; in_ = it_.layers.empty() ? 0 : it_.layers[0].s; last_ = -1; dirty_ = true;
}

void Player::setup(const std::vector<Ask>& asks) {
  const auto was = std::move(asks_);
  asks_ = asks;
  if (!begun_) {
    begun_ = true;
    for (const Ask& a : asks_) if (a.op == "state") first_ = a.text; else if (a.op != "number" && a.op != "text" && a.op != "point" && a.op != "progress") apply(a, true);
    begin(first_);
    for (const Ask& a : asks_) if (a.op == "progress") apply(a, true);
    if (still()) poke();
    collect();
    return;
  }
  for (const Ask& a : was) if (std::none_of(asks_.begin(), asks_.end(), [&](const Ask& b) { return a.op == b.op && a.name == b.name; })) unsay(a);
  for (const Ask& a : asks_) if (std::find(was.begin(), was.end(), a) == was.end()) call(a);
}

/// Nobody says this any more. What it was told and the state it is in stay: those are its own by now
void Player::unsay(const Ask& a) {
  if (a.op == "number" || a.op == "text" || a.op == "point" || a.op == "state") return;
  if (a.op == "color" || a.op == "pointer") { call({a.op, a.name, "own"}); return; }
  if (a.op == "playing" || a.op == "progress") { const auto p = std::find_if(asks_.begin(), asks_.end(), [](const Ask& b) { return b.op == "playing"; }); call({"playing", "", "", p == asks_.end() ? 1 : p->x}); return; }
  call({a.op, a.name, "", a.op == "speed" ? 1.0 : a.op == "loop" || a.op == "mix" ? -1.0 : 0.0});
}

bool Player::call(const Ask& a) { const bool ok = apply(a, false); collect(); return ok; }

bool Player::apply(const Ask& a, bool first) {
  const auto done = [&](bool ok) { if (!first) turn(); return ok; };
  // a number JavaScript made of nothing is no number
  if (!std::isfinite(a.x) || !std::isfinite(a.y)) return false;
  // what is asked for by name has to be there
  if (a.op == "number") return done(it_.set(a.name, a.x, first));
  if (a.op == "text") return done(it_.set(a.name, a.text, first));
  if (a.op == "point") return done(it_.point(a.name, a.x, a.y, first));
  if (a.op == "go") return done(it_.go(a.text, a.x >= 0 ? &a.x : nullptr));
  if (a.op == "state") { first_ = a.text; return a.text.empty() || a.text == state() || done(it_.go(a.text)); }
  if (a.op == "color" && a.text == "own") { for (const auto& [n, i] : d_->names) if (n == a.name) it_.cols[static_cast<size_t>(i)] = d_->cols[static_cast<size_t>(i)]; it_.tick(0); dirty_ = true; return true; }
  if (a.op == "color") { Color c; const bool ok = readColor(a.text, c) && it_.recolor(a.name, c); if (ok && !first) { it_.tick(0); dirty_ = true; } return ok; }
  if (a.op == "pointer") {
    Pointer& p = it_.ptr;
    const Pointer& own = d_->ptr;
    if (a.text == "own") return apply({a.op, a.name, "", a.name == "follow" ? own.follow : a.name == "touch" ? own.touch : a.name == "sensitivity" ? own.sensitivity : a.name == "amount" ? own.amount : a.name == "smooth" ? own.smooth : own.near}, first);
    if (a.name == "follow") { p.follow = a.x != 0; if (!p.follow) it_.point("look", 0, 0); }
    else if (a.name == "touch") { p.touch = a.x != 0; if (!p.touch) it_.drop(); }
    else if (a.name == "sensitivity" && a.x > 0) p.sensitivity = a.x; else if (a.name == "amount") p.amount = a.x; else if (a.name == "smooth") p.smooth = a.x; else if (a.name == "near") p.near = a.x;
    else return false;
    if (!first) poke();
    return true;
  }
  if (a.op == "play" && a.y != 0) { if (!segment(a)) return false; begin(a.text.empty() ? state() : a.text); play(true, "play", first); return true; }
  if (a.op == "play" || a.op == "pause" || a.op == "playing") {
    const bool now = a.op == "play" || (a.op == "playing" && a.x != 0);
    if (a.op == "play" && ended_) { begin(state()); playing_ = false; }   // it had come to its end: once more
    play(now, now ? "play" : "pause", first);
    return true;
  }
  if (a.op == "stop") { play(false, "stop", first); begin(first_); return true; }
  if (a.op == "segment") { if (!segment(a)) return false; if (!first) begin(state()); return true; }
  if (a.op == "mode") { way(speed_, a.text.starts_with("reverse")); const double at = it_.moment(); it_.how.bounce = a.text.ends_with("bounce"); it_.moveTo(at); return a.text.empty() || a.text == "forward" || a.text == "reverse" || a.text == "bounce" || a.text == "reverse-bounce"; }
  if (a.op == "mix") { it_.how.mix = a.x; return true; }
  if (a.op == "tell") { progress_ = a.x != 0; return a.name == "progress"; }
  if (a.op == "seek") { seek(a.x, a.text); return true; }
  if (a.op == "progress") { const std::string s = a.text.empty() ? state() : a.text; seek(unit(a.x) * lengthOf(s), s); return true; }
  if (a.op == "speed") { way(a.x, back_); return true; }
  // more of them than it was told before, and it goes on from where it stands
  if (a.op == "loop") { loop_ = static_cast<int>(std::clamp(a.x, -1.0, 1e6)); it_.how.rounds = std::max(0, loop_); if (ends(in_) && loop_ >= 0) ended_ = false; return true; }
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
  play(false, "pause", !begun_);
  // forwards from its start whichever way it plays: a moment is one picture, however it was come to
  const Play how = std::exchange(it_.how, {});
  begin(state.empty() ? this->state() : state);
  ms = std::clamp(ms, 0.0, 600000.0);
  for (double t = 0; t < ms - 1e-6;) { const double step = std::min(1000.0 / 60, ms - t); it_.tick(step); t += step; }
  it_.how = how;
  if (!how.plain() && !it_.layers.empty() && it_.layers[0].s == in_) it_.moveTo(ms);
  it_.events.clear(); it_.tick(0);
}

void Player::play(bool now, const char* told, bool first) {
  if (now != playing_ && !first) tell(told, state(), "");
  playing_ = now; last_ = -1;
  if (!first) poke();
}

/// Only this much of a state, in ms of it
bool Player::segment(const Ask& a) {
  int in = -1;
  if (!a.text.empty() && !d_->layers.empty()) { const auto& all = d_->layers[0].states; in = static_cast<int>(std::find_if(all.begin(), all.end(), [&](const State& s) { return s.name == a.text; }) - all.begin()); if (in == static_cast<int>(all.size())) return false; }
  it_.how.in = in; it_.how.from = a.x; it_.how.to = a.y < 0 ? 1e9 : a.y;
  return a.y < 0 || a.y > a.x || (a.x == 0 && a.y == 0);
}

/// Turned round it goes on from where it is
void Player::way(double speed, bool back) {
  const double at = it_.moment();
  speed_ = speed; back_ = back;
  if (const bool now = back != (speed < 0); now != it_.how.back) { it_.how.back = now; it_.moveTo(at); ended_ = false; }
}

/// Whether a state comes to an end by itself, the way it is played
bool Player::ends(int s) const {
  if (d_->layers.empty()) return false;
  const State& q = d_->layers[0].states[static_cast<size_t>(s)];
  return !q.clips.empty() && q.ms > 0 && (loops(*d_, q) ? loop_ > 0 : loop_ != 0);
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
  const double lap = it_.lap(), since = it_.t - l.at, all = round && loop_ > 0 ? lap * loop_ : 0;
  // it stays at the end of the last round, and goes on breathing, blinking and looking about
  const bool last = all > 0 && since + dt >= all;
  if (last) l.at = it_.t + dt - all;
  const double at = l.at;
  it_.tick(dt);
  const double far = it_.t - at;
  const bool here = l.at == at;   // and did not go on to something else by itself
  if (round && !last) { if (here && std::floor(far / lap) > std::floor(since / lap)) tell("loop", s->name, text(std::floor(far / lap))); return; }
  if (ended_ || (!last && far < lap)) return;
  // what goes through once is mixed over to its own start: it does not jump there
  if (!round && here && (loop_ == 0 || rounds_ + 1 < loop_)) { tell("loop", s->name, text(++rounds_)); again_ = true; it_.go(s->name); return; }
  ended_ = true;
  tell("complete", s->name, "");
}

bool Player::frame(double ms) {
  if (running()) {
    const double gone = last_ < 0 ? 16 : ms - last_;
    // a little early is on time: screens do not tick evenly
    if (fps_ > 0 && last_ >= 0 && gone < 1000 / fps_ - 2) return false;
    last_ = ms;
    step(std::min(50.0, std::max(0.0, gone)) * std::fabs(speed_));
    dirty_ = true;
    collect();
    if (const double ms = it_.layers.empty() ? 0 : d_->layers[0].states[static_cast<size_t>(in_)].ms; progress_ && ms > 0) { const double at = std::round(it_.moment() * 1000) / 1000; tell("progress", state(), text(at) + '\x1f' + text(at / ms)); }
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
    if (e.kind == Event::state && e.layer == 0) {
      if (std::exchange(again_, false)) continue;   // the same one, once more
      // with less motion there is no way there to be stopped on
      if (!ended_ && ends(in_)) tell(still() ? "complete" : "cancel", d_->layers[0].states[static_cast<size_t>(in_)].name, "");
      in_ = e.state_; ended_ = false; rounds_ = 0;
    }
    if (e.kind == Event::state) tell("state", s.name, l.name); else tell("event", s.emit, "");
  }
  it_.events.clear();
  if (begun_ && playing_ && still() && !ended_ && ends(in_)) { ended_ = true; tell("complete", state(), ""); }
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
