#pragma once
#import <Foundation/Foundation.h>

/// Compiled when the app starts, from here: an app that has this SDK needs no Metal toolchain of its own to build
static NSString* const BloobyShaders = @R"metal(
#include <metal_stdlib>
using namespace metal;

struct Piece { packed_float2 a, b; float before, after; uint draw; };
struct Draw {
  float4 m; float2 at; float line; uint kind;
  float4 box, color, unit; float2 unitAt; uint gradient, rule;
  float4 axis; uint stop, stops, blend; int clip;
  uint into, layer, slot, spare;
};
struct Stop { float at, r, g, b, a; };

float2 on(constant Draw& d, float2 p) { return float2(d.m.x * p.x + d.m.z * p.y, d.m.y * p.x + d.m.w * p.y) + d.at; }
float4 screen(float2 p, float2 size) { return float4(p.x / size.x * 2 - 1, 1 - p.y / size.y * 2, 0, 1); }

// ---- the area of each pixel to the right of an edge, added up along an outline: what is inside comes to 1

struct Edge { float4 position [[position]]; float2 a [[flat]]; float2 b [[flat]]; };

vertex Edge edgeQuad(uint corner [[vertex_id]], uint i [[instance_id]], const device Piece* pieces [[buffer(0)]], constant Draw* draws [[buffer(1)]], constant float2& size [[buffer(2)]]) {
  const Piece p = pieces[i];
  constant Draw& d = draws[p.draw];
  Edge o;
  o.a = on(d, p.a); o.b = on(d, p.b);
  const float x0 = clamp(floor(min(o.a.x, o.b.x)), d.box.x, d.box.z), y0 = max(floor(min(o.a.y, o.b.y)), d.box.y), y1 = max(y0, min(ceil(max(o.a.y, o.b.y)), d.box.w));
  o.position = screen(float2(corner & 1 ? d.box.z : x0, corner & 2 ? y1 : y0), size);
  return o;
}

float upTo(float x) { return x < 0 ? x : x < 1 ? x - x * x * 0.5 : 0.5; }

struct Covers { float much [[color(1)]]; };
fragment Covers edgeArea(Edge e [[stage_in]]) {
  const float2 q = e.position.xy - 0.5;
  const float y0 = clamp(e.a.y, q.y, q.y + 1), y1 = clamp(e.b.y, q.y, q.y + 1);
  // flat, or not in this pixel: nothing, and nothing to divide by
  if (y0 == y1) return {0};
  const float lean = (e.b.x - e.a.x) / (e.b.y - e.a.y);
  const float x0 = e.a.x + (y0 - e.a.y) * lean - q.x, x1 = e.a.x + (y1 - e.a.y) * lean - q.x, lo = min(x0, x1), hi = max(x0, x1);
  const float right = hi <= 0 ? 1 : lo >= 1 ? 0 : hi - lo < 1e-3 ? saturate(1 - (lo + hi) * 0.5) : (upTo(hi) - upTo(lo)) / (hi - lo);
  return {(y1 - y0) * right};
}

// ---- how much of a pixel is within half a width of a piece of a line: the most any piece of it says

struct Line { float4 position [[position]]; float2 p; float2 a [[flat]]; float2 way [[flat]]; float2 size [[flat]]; float4 back [[flat]]; float2 cut [[flat]]; float4 box [[flat]]; };

vertex Line lineQuad(uint corner [[vertex_id]], uint i [[instance_id]], const device Piece* pieces [[buffer(0)]], constant Draw* draws [[buffer(1)]], constant float2& size [[buffer(2)]]) {
  const Piece p = pieces[i];
  constant Draw& d = draws[p.draw];
  Line o;
  const float2 a = p.a, b = p.b, along = b - a;
  const float l = length(along), det = d.m.x * d.m.w - d.m.y * d.m.z;
  o.way = l > 0 ? along / l : float2(1, 0);
  const float2 side = float2(-o.way.y, o.way.x);
  o.back = float4(d.m.w, -d.m.z, -d.m.y, d.m.x) / det;
  // a pixel and a half, in the line's own units
  const float pad = 1.5 * max(length(o.back.xy), length(o.back.zw));
  const float t = corner & 1 ? l + max(p.after, 0.0f) + pad : -max(p.before, 0.0f) - pad, s = (corner & 2 ? 1 : -1) * (d.line + pad);
  o.a = a; o.size = float2(l, d.line); o.box = d.box; o.cut = float2(p.before, p.after);
  o.p = a + o.way * t + side * s;
  o.position = screen(on(d, o.p), size);
  return o;
}

/// The part of a pixel on this side of a straight line `d` pixels away, `n` its direction. Exactly
float side(float d, float2 n) {
  const float a = max(abs(n.x), abs(n.y)), b = min(abs(n.x), abs(n.y)), h = (a + b) * 0.5, x = abs(d);
  if (x >= h) return d > 0;
  if (x <= (a - b) * 0.5) return 0.5 + d / a;
  const float corner = (h - x) * (h - x) / (2 * a * b);
  return d > 0 ? 1 - corner : corner;
}

fragment Covers lineArea(Line l [[stage_in]]) {
  // only what is painted after it is set to nothing again
  if (any(l.position.xy < l.box.xy) || any(l.position.xy > l.box.zw)) return {0};
  const float2 v = l.p - l.a, across = float2(-l.way.y, l.way.x);
  const float t = dot(v, l.way), s = dot(v, across);
  float2 out = across * s;
  if (t < 0 && l.cut.x >= 0) out = v; else if (t > l.size.x && l.cut.y >= 0) out = v - l.way * l.size.x;
  const float far = length(out);
  const float2 n = far > 0 ? out / far : across;
  // that direction in pixels, and how many of them a unit is
  const float2 g = float2(l.back.x * n.x + l.back.z * n.y, l.back.y * n.x + l.back.w * n.y);
  const float k = 1 / length(g);
  float much = side((l.size.y - far) * k, g * k) + side((l.size.y + far) * k, g * k) - 1;
  if (l.cut.x < 0 || l.cut.y < 0) {
    const float2 w = float2(l.back.x * l.way.x + l.back.z * l.way.y, l.back.y * l.way.x + l.back.w * l.way.y);
    const float q = 1 / length(w);
    if (l.cut.x < 0) much *= side(t * q, w * q);
    if (l.cut.y < 0) much *= side((l.size.x - t) * q, w * q);
  }
  return {max(much, 0.0f)};
}

// ---- and what is done with it

struct Cover { float4 position [[position]]; uint draw [[flat]]; };
struct Pixel { half4 picture [[color(0)]]; float much [[color(1)]]; half4 clip [[color(2)]]; half4 one [[color(3)]]; half4 two [[color(4)]]; half4 three [[color(5)]]; half4 four [[color(6)]]; };

vertex Cover coverQuad(uint corner [[vertex_id]], uint i [[instance_id]], constant Draw* draws [[buffer(1)]], constant float2& size [[buffer(2)]]) {
  constant Draw& d = draws[i];
  return {screen(float2(corner & 1 ? max(d.box.z, d.box.x) : d.box.x, corner & 2 ? max(d.box.w, d.box.y) : d.box.y), size), i};
}

float lum(float3 c) { return dot(c, float3(0.3, 0.59, 0.11)); }
float3 withLum(float3 c, float l) {
  c += l - lum(c);
  const float lo = min3(c.r, c.g, c.b), hi = max3(c.r, c.g, c.b);
  if (lo < 0) c = l + (c - l) * l / (l - lo);
  if (hi > 1) c = l + (c - l) * (1 - l) / (hi - l);
  return c;
}
float sat(float3 c) { return max3(c.r, c.g, c.b) - min3(c.r, c.g, c.b); }
float3 withSat(float3 c, float s) { const float lo = min3(c.r, c.g, c.b), span = sat(c); return span > 0 ? (c - lo) * s / span : float3(0); }
float3 hard(float3 b, float3 s) { return select(1 - 2 * (1 - b) * (1 - s), 2 * b * s, s <= 0.5); }

/// b is what is there, s what comes on it. In the order of the format's own list
float3 mixed(uint how, float3 b, float3 s) {
  switch (how) {
    case 1: return b * s;
    case 2: return b + s - b * s;
    case 3: return hard(s, b);
    case 4: return min(b, s);
    case 5: return max(b, s);
    case 6: return select(select(min(float3(1), b / (1 - s)), float3(1), s >= 1), float3(0), b <= 0);
    case 7: return select(select(1 - min(float3(1), (1 - b) / s), float3(0), s <= 0), float3(1), b >= 1);
    case 8: return hard(b, s);
    case 9: { const float3 d = select(sqrt(b), ((16 * b - 12) * b + 4) * b, b <= 0.25); return select(b + (2 * s - 1) * (d - b), b - (1 - 2 * s) * b * (1 - b), s <= 0.5); }
    case 10: return abs(b - s);
    case 11: return b + s - 2 * b * s;
    case 12: return withLum(withSat(s, sat(b)), lum(b));
    case 13: return withLum(withSat(b, sat(s)), lum(b));
    case 14: return withLum(s, lum(b));
    case 15: return withLum(b, lum(s));
  }
  return s;
}

/// `s` over `b`, both multiplied by their alpha
half4 over(uint how, half4 b, float4 s) {
  if (how == 0) return half4(s + float4(b) * (1 - s.a));
  const float4 under = float4(b);
  const float3 cb = under.a > 0 ? saturate(under.rgb / under.a) : float3(0), cs = s.a > 0 ? saturate(s.rgb / s.a) : float3(0);
  return half4(half3(s.rgb * (1 - under.a) + under.rgb * (1 - s.a) + s.a * under.a * mixed(how, cb, cs)), half(s.a + under.a * (1 - s.a)));
}

half4 layerOf(thread const Pixel& p, uint which) { return which == 0 ? p.picture : which == 1 ? p.one : which == 2 ? p.two : which == 3 ? p.three : p.four; }
void setLayer(thread Pixel& p, uint which, half4 to) { if (which == 0) p.picture = to; else if (which == 1) p.one = to; else if (which == 2) p.two = to; else if (which == 3) p.three = to; else p.four = to; }

fragment Pixel cover(Cover c [[stage_in]], Pixel p, constant Draw* draws [[buffer(1)]], constant Stop* stops [[buffer(3)]]) {
  constant Draw& d = draws[c.draw];
  const float under = d.clip < 0 ? 1.0 : float(p.clip[d.clip]);
  if (d.kind == 4) { setLayer(p, d.layer, half4(0)); return p; }
  if (d.kind == 5) { setLayer(p, d.into, over(d.blend, layerOf(p, d.into), float4(layerOf(p, d.layer)) * d.color.a * under)); return p; }
  const float sum = abs(p.much);
  const float much = (d.rule == 0 ? min(sum, 1.0) : d.rule == 1 ? 1 - abs(fmod(sum, 2.0) - 1) : d.rule == 2 ? sum : 1) * under;
  p.much = 0;
  if (d.kind == 3) { p.clip[d.slot] = half(much); return p; }
  if (much <= 0) return p;
  float4 color = d.color;
  if (d.gradient) {
    const float2 q = c.position.xy, uv = float2(d.unit.x * q.x + d.unit.z * q.y, d.unit.y * q.x + d.unit.w * q.y) + d.unitAt, way = d.axis.zw - d.axis.xy;
    const float t = d.gradient == 2 ? length(uv - 0.5) * 2 : dot(uv - d.axis.xy, way) / dot(way, way);
    constant Stop* s = stops + d.stop;
    uint k = 0;
    while (k + 1 < d.stops && s[k + 1].at <= t) k++;
    const float4 from = float4(s[k].r, s[k].g, s[k].b, s[k].a);
    if (k + 1 == d.stops || t <= s[k].at) color = from;
    else color = mix(from, float4(s[k + 1].r, s[k + 1].g, s[k + 1].b, s[k + 1].a), (t - s[k].at) / (s[k + 1].at - s[k].at));
    color.a *= d.color.a;
  }
  color.a *= much;
  setLayer(p, d.into, over(d.blend, layerOf(p, d.into), float4(color.rgb * color.a, color.a)));
  return p;
}
)metal";
