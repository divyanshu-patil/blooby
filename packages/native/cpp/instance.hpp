#pragma once
#include <cstdint>
#include <memory>
#include <string>
#include <vector>

#include "doc.hpp"

/// One character, alive: runtime.js line for line, over plain arrays that are made once.
/// Belongs to one thread at a time. After `start` a tick allocates nothing, but for the first time a thing is needed.
namespace blooby {

/// A point on a spring: where it is, how fast, and where it was going
struct Spring { bool on = false; double x = 0, y = 0, vx = 0, vy = 0, wx = 0, wy = 0; };

/// A colour as it is drawn now, a gradient by its number, or nothing
struct Fill { enum Kind : uint8_t { none, solid, gradient } kind = none; Color color; int which = 0; };

struct Event { enum Kind : uint8_t { state, emit } kind = state; int layer = 0, state_ = 0; };

struct PartState {
  Mat m = same;                    ///< its matrix on the stage
  double o = 1, a = 1;             ///< its opacity, and that with everything it is on
  double turned = 0, bend = 0; bool bent = false;
  Spring lag, tip, grab;
  std::vector<Mat> B;              ///< how far each of its pins or bones has carried it
  std::vector<double> key; bool keyed = false;
  Outlines outline; uint32_t version = 0;   ///< a line that changes, in hundredths as the browser gets it, and how often it has
  bool boxed = false; std::array<double, 4> box{};
  Fill f, l;
  bool dashed = false; std::vector<double> dash; double phase = 0;
};

struct LayerState {
  int s = 0; bool hold = false; double at = 0;
  bool mixing = false; double mix = 0, wait = 0, end = 0; Ease ease;
  std::vector<double> vals, from;
  std::vector<uint8_t> stay;
  const Mix* how = nullptr; std::vector<int> own;     ///< by channel: which of the mix's own, or -1
};

/// How an app wants the first layer played, where that is not how it was made. In ms of a state
struct Play {
  double from = 0, to = 0; int in = -1;     ///< only this much of it, in one state or (-1) in any
  bool back = false, bounce = false;        ///< from the end to the start; there and back again
  int rounds = 0;                           ///< of what loops, then it stays at the end. 0 for on and on
  double mix = -1;                          ///< how long it takes to go over to another state, or as made
  bool plain() const { return to <= from && !back && !bounce && rounds == 0; }
};

class Instance {
 public:
  explicit Instance(std::shared_ptr<const Doc> doc);

  const Doc& doc() const { return *d_; }
  /// Begins again, in a state if one is named. Then `set(…, now)` what it starts with and `tick(0)`.
  void start(const std::string& state = "");
  void tick(double ms);
  /// Runs on unseen to where whatever is happening has ended
  void settle();

  /// False if there is no such input, or it cannot be that
  bool set(const std::string& name, double value, bool now = false);
  bool set(const std::string& name, const std::string& value, bool now = false);
  bool point(const std::string& name, double x, double y, bool now = false);
  bool go(const std::string& state, const double* mixMs = nullptr);
  bool recolor(const std::string& name, const Color& color);
  /// Looks at a pointer dx, dy from the middle of a picture w wide
  void lookAt(double dx, double dy, double w, double far);
  /// How long one round of the first layer's state is, and the moment of it that is seen now
  double lap() const;
  double moment() const;
  /// From here on as if it had just come to that moment
  void moveTo(double ms);
  void drag(int part, double x, double y) { drag_ = {part, x, y}; }
  void drop() { drag_.part = -1; }
  enum class Wants : uint8_t { tap, grab, any };
  /// The top part under a point that wants it, or -1
  int hit(double x, double y, Wants wants) const;

  // what drawing reads
  std::vector<PartState> parts;
  std::vector<LayerState> layers;
  std::vector<double> P; std::vector<size_t> at;   ///< the animated values of every part, and where each part's begin
  std::vector<std::vector<int>> back, front; std::vector<int> roots, order;
  std::vector<Paint> cols;
  std::vector<double> inp, raw; double now[4] = {0, 0, 0, 0};
  std::vector<Event> events;
  Pointer ptr; Play how;
  double t = 0, blink = 0; int64_t seed = 1;
  bool dragging() const { return drag_.part >= 0; }
  /// how much of what a part is turning into shows
  double turning(int part, int k) const;
  void outlineOf(int part, Outlines& out);

 private:
  std::shared_ptr<const Doc> d_;
  std::vector<double> vel_, now_, next_, key_; std::vector<uint8_t> fired_, said_, lid_, gone_; std::vector<double> zkey_;
  Spring late_; double sinX_ = 0, cosX_ = 1, sinY_ = 0, cosY_ = 1;
  struct Drag { int part = -1; double x = 0, y = 0; } drag_;
  double blinkIn_ = 0, blinkT_ = -1; bool fresh_ = true;
  Outlines a_, b_; std::vector<std::array<double, 2>> reach_; std::vector<double> was_, to_, share_, grad_;

  double* p(int i) { return P.data() + at[static_cast<size_t>(i)]; }
  const double* p(int i) const { return P.data() + at[static_cast<size_t>(i)]; }
  bool put(size_t i, double v, bool now);
  bool holds(const Test* tests, size_t n, double since, bool done) const;
  void part(double& from, double& to) const;
  double clock(size_t layer) const;
  void values(const State& s, double t, std::vector<double>& out);
  void enter(size_t layer, int to, const Mix* mix, const double* ms = nullptr);
  void inputs(double dt);
  void blinks(double dt);
  void machine(double dt);
  void rules(double dt);
  void place(int i, double dt);
  void draw(double dt);
  void arrange();
  void arrange(std::vector<int> nodes, std::vector<int>& into);
  Fill paint(const std::vector<int>& list, const double* w) const;
};

double ease(const Ease& e, double t);
/// Its clips go round, or it has none and stays as it is
bool loops(const Doc& d, const State& s);
/// A hose with flesh on it, in 2N + 4 pieces
void limb(const double* c, double a, double b, int n, Outline& out);

}  // namespace blooby
