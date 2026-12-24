#pragma once
#include <array>
#include <cstdint>
#include <vector>

#include "scene.hpp"

/// `Scene`, made ready for a GPU: every outline as straight pieces and every step as a box of pixels. Nothing in it is any one
/// platform's: ios/shared/BloobyMetal.mm draws it, and android/src/main/cpp/BloobyGL.cpp does.
///
/// A pixel keeps, besides its colour: how much of it the outline being drawn covers; four clips; four layers.
/// The quads are drawn in order. An `edge` adds the exact area of each pixel to its right, a `line` keeps the most any piece of
/// a stroke covers, and the boxes after them use what has added up and set it to nothing again.
namespace blooby {

enum class Quad : uint32_t { edge, line, paint, clip, begin, end };

/// One piece of an outline in its own units. For a line: how far its box goes past either end, less than 0 where it is cut straight
struct Piece { float x0, y0, x1, y1, before, after; uint32_t draw; };

/// One box of pixels, and what to do in it. Laid out for the shader: 16-byte rows
struct Draw {
  float m[4]; float at[2]; float half; uint32_t kind;     ///< outline → pixels; half of a line's width, in its units
  float box[4];                                           ///< x0 y0 x1 y1 in pixels
  float color[4];                                         ///< red green blue alpha, not multiplied. With a gradient or a layer only its alpha counts
  float unit[4]; float unitAt[2]; uint32_t gradient, rule;   ///< pixels → the gradient's unit box; 0 none, 2 radial, 3 linear; 0 non-zero, 1 even-odd, 2 a line, 3 all of the box
  float axis[4];                                          ///< a linear gradient's from and to
  uint32_t stop, stops, blend; int32_t clip;              ///< which clip it is under, -1 none
  uint32_t into, layer, slot, spare;                      ///< the layer it goes to (0: the picture), the one it takes or clears, and the clip it writes
};
struct Stop { float at, r, g, b, a; };

/// What to give the GPU, in order: `count` quads of the kind from `first` on, of `pieces` for edges and lines, of `draws` for the rest
struct Step { Quad kind; uint32_t first, count; };

class Mesh {
 public:
  void learn(const std::vector<int32_t>& updates);
  void build(const std::vector<int32_t>& ops, const Mat& view, double width, double height);
  void forget() { paths_.clear(); gradients_.clear(); stops.clear(); }

  std::vector<Piece> pieces;
  std::vector<Draw> draws;
  std::vector<Stop> stops;
  std::vector<Step> steps;

  static constexpr int clips = 4, layers = 4;

 private:
  struct Sub { size_t from, to; bool closed; };
  struct Flat {
    std::vector<uint8_t> verbs; std::vector<float> xy;
    float x0 = 0, y0 = 0, x1 = 0, y1 = 0;
    double scale = -1; std::vector<float> points; std::vector<Sub> subs;   ///< as straight pieces, fine enough for this scale
  };
  struct Gradient { uint32_t kind = 0, stop = 0, stops = 0; float axis[4] = {}; };
  using Box = std::array<float, 4>;
  struct Level { bool layer; size_t clips; int32_t clip; uint32_t into; size_t draw; Box seen; };

  std::vector<Flat> paths_; std::vector<Gradient> gradients_;
  std::vector<Level> open_; std::vector<size_t> clips_;   ///< where in the ops each clip is, to do it again
  std::vector<float> dashes_, line_;
  Mat view_ = same;
  Box seen_{};                                 ///< nothing outside it shows, for what clips it
  int32_t clip_ = -1; int saves_ = 0; uint32_t into_ = 0; size_t owner_[4] = {};

  const Flat* flat(size_t id, const Mat& m);
  Draw& draw(Quad kind);
  void place(Draw& d, const Flat& f, const Mat& m, double line);
  void step(Quad kind, size_t first, size_t count);
  void edges(const Flat& f, uint32_t draw);
  void stroke(const Flat& f, double half, int cap, const std::vector<float>& dash, double phase, uint32_t draw);
  void run(const float* points, size_t count, bool closed, double half, int cap, uint32_t draw);
  void clip(const std::vector<int32_t>& ops, size_t at, int32_t slot, int32_t under);
};

}  // namespace blooby
