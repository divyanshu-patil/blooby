#pragma once
#import <CoreGraphics/CoreGraphics.h>

#ifdef __cplusplus
#include <cstdint>
#include <vector>

/// Walks a `blooby::Scene` with CoreGraphics, which is what Safari draws SVG with. Not shipped: the tests hold what the GPU draws to it.
class BloobyPainter {
 public:
  BloobyPainter() = default;
  ~BloobyPainter() { forget(); }
  BloobyPainter(const BloobyPainter&) = delete;
  BloobyPainter& operator=(const BloobyPainter&) = delete;

  /// The outlines and gradients that are new
  void learn(const std::vector<int32_t>& updates);
  /// `context` has y pointing down and the character's own units
  void paint(CGContextRef context, const std::vector<int32_t>& ops) const;
  void forget();

 private:
  struct Gradient { int kind = 0; CGPoint from{}, to{}; CGGradientRef colors = nullptr; };
  std::vector<CGPathRef> paths_;
  std::vector<Gradient> gradients_;
};
#endif
