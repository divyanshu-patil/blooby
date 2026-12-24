#import "BloobyPainter.h"

#include <bit>

#include "../../cpp/scene.hpp"

using blooby::Op;

namespace {

CGColorSpaceRef sRGB() { static CGColorSpaceRef space = CGColorSpaceCreateWithName(kCGColorSpaceSRGB); return space; }

struct Cells {
  const int32_t* at;
  int32_t cell() { return *at++; }
  CGFloat f() { return std::bit_cast<float>(*at++); }
  CGAffineTransform matrix() { const CGFloat a = f(), b = f(), c = f(), d = f(), x = f(), y = f(); return {a, b, c, d, x, y}; }
  CGRect rect() { const CGFloat x = f(), y = f(), w = f(), h = f(); return {{x, y}, {w, h}}; }
};

// in the order of the format's own list
constexpr CGBlendMode blends[] = {kCGBlendModeNormal, kCGBlendModeMultiply, kCGBlendModeScreen, kCGBlendModeOverlay, kCGBlendModeDarken, kCGBlendModeLighten, kCGBlendModeColorDodge, kCGBlendModeColorBurn, kCGBlendModeHardLight, kCGBlendModeSoftLight, kCGBlendModeDifference, kCGBlendModeExclusion, kCGBlendModeHue, kCGBlendModeSaturation, kCGBlendModeColor, kCGBlendModeLuminosity};
constexpr CGLineCap caps[] = {kCGLineCapRound, kCGLineCapButt, kCGLineCapSquare};

struct Paint { bool gradient; CGFloat rgba[4]; int which; CGRect box; };
Paint paintOf(Cells& c) {
  Paint p{};
  p.gradient = c.cell() != 0;
  if (p.gradient) { p.which = c.cell(); p.box = c.rect(); } else { for (CGFloat& v : p.rgba) v = c.f(); c.cell(); }
  return p;
}

}  // namespace

void BloobyPainter::forget() {
  for (CGPathRef p : paths_) CGPathRelease(p);
  for (const Gradient& g : gradients_) CGGradientRelease(g.colors);
  paths_.clear(); gradients_.clear();
}

void BloobyPainter::learn(const std::vector<int32_t>& updates) {
  Cells c{updates.data()};
  for (const int32_t* end = updates.data() + updates.size(); c.at < end;) {
    const bool path = c.cell() == static_cast<int32_t>(Op::path);
    const size_t id = static_cast<size_t>(c.cell());
    if (path) {
      if (id >= paths_.size()) paths_.resize(id + 1, nullptr);
      CGMutablePathRef p = CGPathCreateMutable();
      const int verbs = c.cell();
      const int32_t* verb = c.at;
      c.at += verbs + 1;
      for (int k = 0; k < verbs; k++) switch (verb[k]) {
        case blooby::moveTo: { const CGFloat x = c.f(), y = c.f(); CGPathMoveToPoint(p, nullptr, x, y); break; }
        case blooby::lineTo: { const CGFloat x = c.f(), y = c.f(); CGPathAddLineToPoint(p, nullptr, x, y); break; }
        case blooby::curveTo: { const CGFloat a = c.f(), b = c.f(), d = c.f(), e = c.f(), x = c.f(), y = c.f(); CGPathAddCurveToPoint(p, nullptr, a, b, d, e, x, y); break; }
        default: CGPathCloseSubpath(p);
      }
      CGPathRelease(paths_[id]);
      paths_[id] = p;
    } else {
      if (id >= gradients_.size()) gradients_.resize(id + 1);
      Gradient& g = gradients_[id];
      g.kind = c.cell();
      g.from.x = c.f(); g.from.y = c.f(); g.to.x = c.f(); g.to.y = c.f();
      const size_t stops = static_cast<size_t>(c.cell());
      std::vector<CGFloat> at(stops), rgba;
      for (size_t k = 0; k < stops; k++) { at[k] = c.f(); for (int i = 0; i < 4; i++) rgba.push_back(c.f()); }
      CGGradientRelease(g.colors);
      g.colors = CGGradientCreateWithColorComponents(sRGB(), rgba.data(), at.data(), stops);
    }
  }
}

void BloobyPainter::paint(CGContextRef ctx, const std::vector<int32_t>& ops) const {
  std::vector<bool> layered;   // of each save that is open: whether it is a picture of its own
  const auto path = [&](int32_t id) { return static_cast<size_t>(id) < paths_.size() ? paths_[static_cast<size_t>(id)] : nullptr; };
  // inside a clip already set to what is to be coloured
  const auto wash = [&](const Paint& p, CGFloat alpha) {
    const Gradient& g = gradients_[static_cast<size_t>(p.which)];
    CGContextSetAlpha(ctx, alpha);
    CGContextConcatCTM(ctx, {p.box.size.width, 0, 0, p.box.size.height, p.box.origin.x, p.box.origin.y});
    constexpr auto on = kCGGradientDrawsBeforeStartLocation | kCGGradientDrawsAfterEndLocation;
    if (g.kind == blooby::Paint::radial) CGContextDrawRadialGradient(ctx, g.colors, {0.5, 0.5}, 0, {0.5, 0.5}, 0.5, on); else CGContextDrawLinearGradient(ctx, g.colors, g.from, g.to, on);
  };
  CGContextSetFillColorSpace(ctx, sRGB()); CGContextSetStrokeColorSpace(ctx, sRGB());
  CGContextSetLineJoin(ctx, kCGLineJoinRound);
  for (Cells c{ops.data()};;) {
    const Op op = static_cast<Op>(c.cell());
    switch (op) {
      case Op::save: CGContextSaveGState(ctx); layered.push_back(false); break;
      case Op::layer: {
        CGContextSaveGState(ctx); layered.push_back(true);
        CGContextSetAlpha(ctx, c.f()); CGContextSetBlendMode(ctx, blends[c.cell()]);
        CGContextBeginTransparencyLayerWithRect(ctx, c.rect(), nullptr);
        break;
      }
      case Op::restore: if (layered.back()) CGContextEndTransparencyLayer(ctx); CGContextRestoreGState(ctx); layered.pop_back(); break;
      case Op::clip: {
        const CGPathRef p = path(c.cell());
        const bool evenOdd = c.cell() != 0;
        const CGAffineTransform m = c.matrix(), was = CGContextGetCTM(ctx);
        CGContextConcatCTM(ctx, m); CGContextBeginPath(ctx); if (p) CGContextAddPath(ctx, p);
        // a clip lasts and its matrix must not
        CGContextConcatCTM(ctx, CGAffineTransformConcat(was, CGAffineTransformInvert(CGContextGetCTM(ctx))));
        if (!p || CGContextIsPathEmpty(ctx)) CGContextClipToRect(ctx, CGRectZero); else if (evenOdd) CGContextEOClip(ctx); else CGContextClip(ctx);
        break;
      }
      case Op::fill: case Op::stroke: {
        const CGPathRef p = path(c.cell());
        const CGAffineTransform m = c.matrix();
        const CGFloat alpha = c.f();
        const CGBlendMode blend = blends[c.cell()];
        const Paint paint = paintOf(c);
        CGFloat width = 0, phase = 0, dashes[4100];
        CGLineCap cap = kCGLineCapRound;
        size_t many = 0;
        if (op == Op::stroke) { width = c.f(); cap = caps[c.cell()]; phase = c.f(); many = static_cast<size_t>(c.cell()); for (size_t k = 0; k < many; k++) { const CGFloat v = c.f(); if (k < 4100) dashes[k] = v; } }
        if (!p) break;
        CGContextSaveGState(ctx);
        CGContextConcatCTM(ctx, m);
        if (blend != kCGBlendModeNormal) CGContextSetBlendMode(ctx, blend);
        CGContextBeginPath(ctx); CGContextAddPath(ctx, p);
        if (op == Op::fill) {
          if (paint.gradient) { CGContextClip(ctx); wash(paint, alpha); }
          else { CGContextSetRGBFillColor(ctx, paint.rgba[0], paint.rgba[1], paint.rgba[2], paint.rgba[3] * alpha); CGContextFillPath(ctx); }
        } else {
          CGContextSetLineWidth(ctx, width); CGContextSetLineCap(ctx, cap);
          if (many) CGContextSetLineDash(ctx, phase, dashes, std::min<size_t>(many, 4100));
          if (paint.gradient) { CGContextReplacePathWithStrokedPath(ctx); CGContextClip(ctx); wash(paint, alpha); }
          else { CGContextSetRGBStrokeColor(ctx, paint.rgba[0], paint.rgba[1], paint.rgba[2], paint.rgba[3] * alpha); CGContextStrokePath(ctx); }
        }
        CGContextRestoreGState(ctx);
        break;
      }
      case Op::rect: { const CGRect r = c.rect(); const Paint p = paintOf(c); CGContextSetRGBFillColor(ctx, p.rgba[0], p.rgba[1], p.rgba[2], p.rgba[3]); CGContextFillRect(ctx, r); break; }
      default: return;
    }
  }
}
