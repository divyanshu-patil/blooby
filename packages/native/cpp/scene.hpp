#pragma once
#include <bit>
#include <cstdint>
#include <vector>

#include "instance.hpp"

/// What to draw this frame, as one flat list any renderer can walk: the web player's SVG without the SVG. Same order, same
/// numbers, rounded the same way. A renderer is a loop over `ops`: see ios/BloobyCanvas.mm, android/…/BloobyCanvas.kt, tests/svg.hpp.
///
/// Every cell is 32 bits, an int or the bits of a float (f). Coordinates are the character's own; put `Player::view` on first.
///
///   path      id, verbs, that many verbs (Verb), coordinates, that many f       remember this outline under this number
///   gradient  id, 2 radial or 3 linear, x1 y1 x2 y2 f, stops, each: at r g b a f   … and this paint. In the unit box
///   save · restore
///   layer     alpha f, blend, x y w h f             all until its restore is one picture, laid down that see-through, that blended; none of it is outside the box
///   clip      path, 0 non-zero or 1 even-odd, matrix 6f
///   fill      path, matrix 6f, alpha f, blend, paint
///   stroke    path, matrix 6f, alpha f, blend, paint, width f, cap, phase f, dashes, that many f     joins are round
///   rect      x y w h f, paint
///
///   paint is six cells: 0, r g b a f (0 to 1), the same as 0xAARRGGBB. Or 1, gradient id, x y w h f: the box it fills
namespace blooby {

enum class Op : int32_t { end, path, gradient, save, restore, layer, clip, fill, stroke, rect };

class Scene {
 public:
  explicit Scene(const Doc& d);
  /// Writes the frame. False when it is the one before again, and there is nothing to draw.
  bool build(Instance& it, const Color* background);
  /// `path` and `gradient` cells since they were last taken: do these first, once, then `taken()`
  std::vector<int32_t> updates;
  std::vector<int32_t> ops;
  void taken() { updates.clear(); }
  /// How far what is drawn goes, in the character's units: it may be more than its box
  struct Area {
    double x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    bool none() const { return x1 <= x0 || y1 <= y0; }
    void add(double x, double y, double by = 0) { x0 = std::min(x0, x - by); y0 = std::min(y0, y - by); x1 = std::max(x1, x + by); y1 = std::max(y1, y + by); }
    void within(const Area& a) { x0 = std::max(x0, a.x0); y0 = std::max(y0, a.y0); x1 = std::min(x1, a.x1); y1 = std::min(y1, a.y1); }
  };
  const Area& reach() const { return reach_; }
  /// The renderer lost what it remembered: say everything again
  void again() { sent_.assign(sent_.size(), 0); gradients_ = false; last_.clear(); }

 private:
  struct Box { uint32_t version = 0; double x = 0, y = 0, w = 0, h = 0; };
  const Doc* d_; Instance* it_ = nullptr;
  std::vector<int32_t> last_;
  std::vector<uint32_t> sent_; std::vector<Box> boxes_; bool gradients_ = false;
  std::vector<size_t> open_;   // where the box of each layer that is open is to be written
  std::vector<Area> areas_, hulls_; std::vector<uint32_t> hullVersions_; Area reach_, clip_;
  std::vector<std::vector<float>> cuts_; std::vector<uint32_t> cutVersions_; std::vector<float> cut_; Outlines scratch_;

  void put(Op op) { ops.push_back(static_cast<int32_t>(op)); }
  void put(int v) { ops.push_back(v); }
  void num(double v) { ops.push_back(std::bit_cast<int32_t>(static_cast<float>(v))); }
  void matrix(int part, double dy = 0);
  bool paint(const Fill& f, int part);
  void layer(double alpha, Blend blend);
  void restore(bool layer);
  Area areaOf(int part, double line, double dy);
  void covers(int part, double line, double dy);
  void path(int id, uint32_t version, const Outlines* lines, const Path* path);
  void cutPath(size_t k);
  void clip(int part);
  int draws(int part, int most);
  void own(int part, double alpha, Blend blend);
  void halo(int root, double extra, const Color& c, double dy);
  void halo(int part, bool top, int by, double extra, const Color& c, double dy);
  void node(int part, double alpha, Blend blend);
};

}  // namespace blooby
