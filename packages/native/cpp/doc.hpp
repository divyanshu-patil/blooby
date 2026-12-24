#pragma once
#include <cstddef>
#include <memory>
#include <string>
#include <utility>
#include <vector>

#include "num.hpp"
#include "schema.gen.hpp"

/// The compiled character, as compile.ts makes it and binary.ts keeps it. Never changes once loaded, so every view of the
/// same file shares one. The names are those of `Doc` in runtime.d.ts, which says what each means.
namespace blooby {

using schema::Blend;
using schema::Cap;

/// red, green, blue 0 to 255, alpha 0 to 1
struct Color { double r = 0, g = 0, b = 0, a = 1; };
struct Paint { enum Kind : uint8_t { solid, none, radial, linear } kind = solid; Color color; double angle = 0; std::vector<Color> stops; };
struct Ease { schema::Ease kind = schema::Ease::io; std::array<double, 4> curve{}; };

/// x, y, then c1x, c1y, c2x, c2y, x, y for each curve
struct Outline { bool closed = false; std::vector<double> xy; };
using Outlines = std::vector<Outline>;
enum Verb : uint8_t { moveTo, lineTo, curveTo, closePath };
struct Path { std::vector<uint8_t> verbs; std::vector<double> xy; };

struct Test { int input = 0, op = 0; double value = 0; };
struct OwnMix { int channel = 0; double ms = 0; Ease ease; double after = 0; };
struct Mix { double ms = 220; Ease ease; double after = 0; std::vector<OwnMix> own; };

struct Key { double t = 0, v = 0; Ease ease; };
struct Track { int channel = 0; std::vector<Key> keys; };
struct Clip { std::string name; double ms = 0; bool loop = false; std::vector<Track> tracks; };
struct State { std::string name; std::vector<int> poses, clips; double ms = 0, stay = 0; int then = -1; bool mixed = false; Mix mix; std::string emit; };
struct Move { bool any = true; std::vector<int> from; int to = 0; std::vector<Test> when; bool mixed = false; Mix mix; };
struct Layer { std::string name; std::vector<State> states; std::vector<Move> moves; };

struct Input { std::string name; enum Type : uint8_t { number, boolean, choice, trigger } type = number; double min = 0, max = 1, value = 0, k = 0, c = 0; std::vector<std::string> options; };
struct Channel { int part = 0, slot = 0; };
struct Blink { bool on = false; double least = 2.4, most = 5, close = 70, open = 130, twice = 0.15; };
struct Pointer { bool follow = true, touch = true; double sensitivity = 1, amount = 1, smooth = -1, near = 0; };

struct Drive { int input = 0, slot = 0; std::vector<double> values; };
struct Copy { int part = 0, slot = 0; double much = 1; };
struct Bound { int part = -1; Mat back = same; };
struct Over { int color = 0; bool line = false; };

struct Part {
  std::string id;
  int p = -1, w = 0;
  double x = 0, y = 0, px = 0, py = 0, rot = 0, sx = 1, sy = 1, o = 1, lift = 0;
  /// what it is drawn with: one of these, or nothing
  bool drawn = false, still = false;   // still: `path` is all it ever is
  Path path;
  std::vector<Outlines> v;             // the shapes it can be
  Outlines cut;                        // its outline, when others are cut by it and it never changes
  struct Hose { int to = -1; double x = 0, y = 0, length = 0, side = 1, a = 0, b = 0, elbow = 0; } hose;
  bool boxed = false; std::array<double, 4> box{};
  double len = 0; std::array<double, 2> tip{0, 40};
  std::vector<std::array<double, 2>> pins;
  int pin = -1; Mat pinBack = same;
  Bound on;
  bool looks = false, late = false; std::array<double, 3> look{};
  bool lags = false, swings = false; std::array<double, 3> lag{}; std::array<double, 4> swing{};
  std::vector<std::array<double, 4>> move;    // slot, how much, Hz, phase
  std::vector<std::array<double, 3>> limit;   // slot, from, to
  std::vector<Drive> drive;
  std::vector<std::pair<int, double>> blink;
  int aim = -1; double aimed = 1;
  std::vector<Copy> copy;
  struct Ik { int to = -1; double x = 0, y = 0, side = 1, soft = 0; bool stretch = false; } ik;
  struct Bone { int part = 0; double x = 0, y = 0; };
  std::vector<Bone> chain;
  double mix = 1;
  std::vector<Bound> skin;
  std::vector<std::vector<std::vector<double>>> sw, sg;   // per outline, per point, per bone
  std::vector<double> held;
  std::string tap; bool taps = false, grabs = false; double grab = 0;
  bool shows = false; Test show;
  std::vector<int> f, l; double lw = 0; Cap cap = Cap::round;
  std::vector<double> dash; bool trim = false;
  Blend blend = Blend::normal;
  int cutBy = -1, mask = -1;
  bool sticker = false, edge = false; double border = 0; Color borderColor, edgeColor;
  std::vector<Over> ov;
  double z = 0, ztie = 0;

  int shapes() const { return v.empty() ? 0 : static_cast<int>(v.size()) - 1; }
  int fills() const { return f.empty() ? 0 : static_cast<int>(f.size()) - 1; }
};

struct Doc {
  std::string name;
  double w = 0, h = 0;
  bool hasBg = false; Color bg;
  std::vector<Paint> cols;
  std::vector<std::pair<std::string, int>> names;
  std::vector<Part> parts;
  /// which parts lie under and over each, back to front, and the ones on nothing; `order` is everything back to front
  std::vector<std::vector<int>> back, front; std::vector<int> roots, order;
  std::vector<Channel> ch;
  std::vector<Input> in;
  std::vector<std::vector<std::pair<int, double>>> poses;
  std::vector<Clip> clips;
  std::vector<Layer> layers;
  Blink blink; int blinkIn = -1;
  Pointer ptr;
  bool zs = false;              // its layers change places
  std::vector<int> cuts;        // the parts others are cut by
  std::vector<uint8_t> blendUnder;   // something on this part blends with what is beneath it

  int input(const std::string& name) const;
};

/// #rgb, #rgba, #rrggbb or #rrggbbaa
bool readColor(const std::string& text, Color& out);

struct Loaded { std::shared_ptr<const Doc> doc; std::string code, message; };
/// Reads the bytes of a `.blooby` file. They may come from anywhere: whatever is wrong with them comes back as a code and a sentence.
/// Safe on any thread.
Loaded load(const uint8_t* bytes, size_t size);

}  // namespace blooby
