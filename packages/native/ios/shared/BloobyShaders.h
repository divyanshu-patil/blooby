#pragma once
#import <Foundation/Foundation.h>

#include "../../cpp/shade.hpp"

/// Compiled when the app starts, from here: an app that has this SDK needs no Metal toolchain of its own to build.
/// What a pixel is comes from cpp/shade.hpp, which Android draws with too; the rest is how Metal gets it there.
static NSString* const BloobyFirst = @R"metal(
#include <metal_stdlib>
using namespace metal;

typedef float2 vec2; typedef float3 vec3; typedef float4 vec4;
#define mod fmod
struct Stop { float at, r, g, b, a; };
#define STOPS constant Stop* stops,
#define STOP_AT(i) stops[i].at
#define STOP_COLOR(i) float4(stops[i].r, stops[i].g, stops[i].b, stops[i].a)
)metal";

static NSString* const BloobyLast = @R"metal(
struct Piece { packed_float2 a, b; packed_float2 cut; uint draw; };
struct Draw {
  float4 m; float2 at; float line; uint kind;
  float4 box, color, unit; float2 unitAt; uint gradient, rule;
  float4 axis; uint stop, stops, blend; int clip;
  uint into, layer, slot, spare;
};

float4 screen(float2 p, float2 size) { return float4(p.x / size.x * 2 - 1, 1 - p.y / size.y * 2, 0, 1); }

struct Edge { float4 position [[position]]; float2 a [[flat]]; float2 b [[flat]]; };

vertex Edge edgeQuad(uint corner [[vertex_id]], uint i [[instance_id]], const device Piece* pieces [[buffer(0)]], constant Draw* draws [[buffer(1)]], constant float2& size [[buffer(2)]]) {
  constant Draw& d = draws[pieces[i].draw];
  Edge o;
  o.a = on(d.m, d.at, pieces[i].a); o.b = on(d.m, d.at, pieces[i].b);
  o.position = screen(edgeCorner(o.a, o.b, d.box, corner), size);
  return o;
}

struct Covers { float much [[color(1)]]; };
fragment Covers edgePixel(Edge e [[stage_in]]) { return {edgeArea(e.a, e.b, e.position.xy - 0.5)}; }

struct Line { float4 position [[position]]; float2 p; float2 a [[flat]]; float2 way [[flat]]; float2 size [[flat]]; float4 back [[flat]]; float2 cut [[flat]]; float4 box [[flat]]; };

vertex Line lineQuad(uint corner [[vertex_id]], uint i [[instance_id]], const device Piece* pieces [[buffer(0)]], constant Draw* draws [[buffer(1)]], constant float2& size [[buffer(2)]]) {
  const Piece p = pieces[i];
  constant Draw& d = draws[p.draw];
  Line o;
  o.a = p.a; o.way = lineWay(p.a, p.b); o.size = float2(length(float2(p.b) - float2(p.a)), d.line); o.back = lineBack(d.m); o.box = d.box; o.cut = p.cut;
  o.p = lineCorner(p.a, p.b, p.cut, d.line, o.back, corner);
  o.position = screen(on(d.m, d.at, o.p), size);
  return o;
}

fragment Covers linePixel(Line l [[stage_in]]) {
  // only what is painted after it is set to nothing again
  if (any(l.position.xy < l.box.xy) || any(l.position.xy > l.box.zw)) return {0};
  return {lineArea(l.p - l.a, l.way, l.size, l.back, l.cut)};
}

struct Cover { float4 position [[position]]; uint draw [[flat]]; };
struct Pixel { half4 picture [[color(0)]]; float much [[color(1)]]; half4 clip [[color(2)]]; half4 one [[color(3)]]; half4 two [[color(4)]]; half4 three [[color(5)]]; half4 four [[color(6)]]; };

vertex Cover coverQuad(uint corner [[vertex_id]], uint i [[instance_id]], constant Draw* draws [[buffer(1)]], constant float2& size [[buffer(2)]]) {
  constant Draw& d = draws[i];
  return {screen(float2(corner & 1 ? max(d.box.z, d.box.x) : d.box.x, corner & 2 ? max(d.box.w, d.box.y) : d.box.y), size), i};
}

half4 layerOf(thread const Pixel& p, uint which) { return which == 0 ? p.picture : which == 1 ? p.one : which == 2 ? p.two : which == 3 ? p.three : p.four; }
void setLayer(thread Pixel& p, uint which, float4 v) { const half4 to = half4(v); if (which == 0) p.picture = to; else if (which == 1) p.one = to; else if (which == 2) p.two = to; else if (which == 3) p.three = to; else p.four = to; }

fragment Pixel cover(Cover c [[stage_in]], Pixel p, constant Draw* draws [[buffer(1)]], constant Stop* stops [[buffer(3)]]) {
  constant Draw& d = draws[c.draw];
  const float under = d.clip < 0 ? 1.0 : float(p.clip[d.clip]);
  if (d.kind == 4) { setLayer(p, d.layer, float4(0)); return p; }
  if (d.kind == 5) { setLayer(p, d.into, over(d.blend, float4(layerOf(p, d.into)), float4(layerOf(p, d.layer)) * d.color.a * under)); return p; }
  const float much = ruled(d.rule, p.much) * under;
  p.much = 0;
  if (d.kind == 3) { p.clip[d.slot] = half(much); return p; }
  if (much <= 0) return p;
  float4 color = d.color;
  if (d.gradient) { color = ramp(stops, d.stop, d.stops, along(d.gradient, d.axis, on(d.unit, d.unitAt, c.position.xy))); color.a *= d.color.a; }
  color.a *= much;
  setLayer(p, d.into, over(d.blend, float4(layerOf(p, d.into)), float4(color.rgb * color.a, color.a)));
  return p;
}
)metal";
