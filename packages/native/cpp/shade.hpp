#pragma once

/// What a pixel is, on every GPU: Metal's shaders (ios/shared/BloobyShaders.h) and OpenGL's (android/src/main/cpp/BloobyGL.cpp) both
/// start with this text, so a character is the same on both because it is the same. It keeps to what the two languages have in
/// common: numbers with a point, no pointers; `vec2`, `mod` and where the stops are is said by each before it.
static const char* const BloobyShade = R"shade(
vec2 on(vec4 m, vec2 at, vec2 p) { return vec2(m.x * p.x + m.z * p.y, m.y * p.x + m.w * p.y) + at; }

// ---- the area of each pixel to the right of an edge, added up along an outline: what is inside comes to 1

/// The pixels an edge has something to say to. Corners: 1 is on the right, 2 is below
vec2 edgeCorner(vec2 a, vec2 b, vec4 box, uint corner) {
  float x0 = clamp(floor(min(a.x, b.x)), box.x, box.z), y0 = max(floor(min(a.y, b.y)), box.y), y1 = max(y0, min(ceil(max(a.y, b.y)), box.w));
  return vec2((corner & 1u) != 0u ? box.z : x0, (corner & 2u) != 0u ? y1 : y0);
}

float upTo(float x) { return x < 0.0 ? x : x < 1.0 ? x - x * x * 0.5 : 0.5; }

/// q is the pixel's near corner
float edgeArea(vec2 a, vec2 b, vec2 q) {
  float y0 = clamp(a.y, q.y, q.y + 1.0), y1 = clamp(b.y, q.y, q.y + 1.0);
  // flat, or not in this pixel: nothing, and nothing to divide by
  if (y0 == y1) return 0.0;
  float lean = (b.x - a.x) / (b.y - a.y);
  float x0 = a.x + (y0 - a.y) * lean - q.x, x1 = a.x + (y1 - a.y) * lean - q.x, lo = min(x0, x1), hi = max(x0, x1);
  float right = hi <= 0.0 ? 1.0 : lo >= 1.0 ? 0.0 : hi - lo < 0.001 ? clamp(1.0 - (lo + hi) * 0.5, 0.0, 1.0) : (upTo(hi) - upTo(lo)) / (hi - lo);
  return (y1 - y0) * right;
}

// ---- how much of a pixel is within half a width of a piece of a line: the most any piece of it says

/// Pixels to the line's own units
vec4 lineBack(vec4 m) { return vec4(m.w, -m.z, -m.y, m.x) / (m.x * m.w - m.y * m.z); }
vec2 lineWay(vec2 a, vec2 b) { vec2 along = b - a; float l = length(along); return l > 0.0 ? along / l : vec2(1.0, 0.0); }

vec2 lineCorner(vec2 a, vec2 b, vec2 cut, float line, vec4 back, uint corner) {
  vec2 way = lineWay(a, b);
  // a pixel and a half, in the line's own units
  float pad = 1.5 * max(length(back.xy), length(back.zw));
  float t = (corner & 1u) != 0u ? length(b - a) + max(cut.y, 0.0) + pad : -max(cut.x, 0.0) - pad, s = ((corner & 2u) != 0u ? 1.0 : -1.0) * (line + pad);
  return a + way * t + vec2(-way.y, way.x) * s;
}

/// The part of a pixel on this side of a straight line `d` pixels away, `n` its direction. Exactly
float side(float d, vec2 n) {
  float a = max(abs(n.x), abs(n.y)), b = min(abs(n.x), abs(n.y)), h = (a + b) * 0.5, x = abs(d);
  if (x >= h) return d > 0.0 ? 1.0 : 0.0;
  if (x <= (a - b) * 0.5) return 0.5 + d / a;
  float corner = (h - x) * (h - x) / (2.0 * a * b);
  return d > 0.0 ? 1.0 - corner : corner;
}

/// v is where the pixel is from the start of the piece, in the line's units; size is how long that is and half the width
float lineArea(vec2 v, vec2 way, vec2 size, vec4 back, vec2 cut) {
  vec2 across = vec2(-way.y, way.x);
  float t = dot(v, way), s = dot(v, across);
  vec2 off = across * s;
  if (t < 0.0 && cut.x >= 0.0) off = v; else if (t > size.x && cut.y >= 0.0) off = v - way * size.x;
  float far = length(off);
  vec2 n = far > 0.0 ? off / far : across;
  // that direction in pixels, and how many of them a unit is
  vec2 g = vec2(back.x * n.x + back.z * n.y, back.y * n.x + back.w * n.y);
  float k = 1.0 / length(g);
  float much = side((size.y - far) * k, g * k) + side((size.y + far) * k, g * k) - 1.0;
  if (cut.x < 0.0 || cut.y < 0.0) {
    vec2 w = vec2(back.x * way.x + back.z * way.y, back.y * way.x + back.w * way.y);
    float q = 1.0 / length(w);
    if (cut.x < 0.0) much *= side(t * q, w * q);
    if (cut.y < 0.0) much *= side((size.x - t) * q, w * q);
  }
  return max(much, 0.0);
}

// ---- and what is done with it

/// 0 non-zero, 1 even-odd, 2 a line, 3 all of the box
float ruled(uint rule, float sum) {
  sum = abs(sum);
  return rule == 0u ? min(sum, 1.0) : rule == 1u ? 1.0 - abs(mod(sum, 2.0) - 1.0) : rule == 2u ? sum : 1.0;
}

/// How far along a gradient: 2 is a round one, 3 goes from axis.xy to axis.zw
float along(uint kind, vec4 axis, vec2 uv) { vec2 way = axis.zw - axis.xy; return kind == 2u ? length(uv - 0.5) * 2.0 : dot(uv - axis.xy, way) / dot(way, way); }

vec4 ramp(STOPS uint first, uint count, float t) {
  uint k = 0u;
  while (k + 1u < count && STOP_AT(first + k + 1u) <= t) k++;
  k += first;
  if (k + 1u == first + count || t <= STOP_AT(k)) return STOP_COLOR(k);
  return mix(STOP_COLOR(k), STOP_COLOR(k + 1u), (t - STOP_AT(k)) / (STOP_AT(k + 1u) - STOP_AT(k)));
}

float lum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
vec3 withLum(vec3 c, float l) {
  c += l - lum(c);
  float lo = min(c.x, min(c.y, c.z)), hi = max(c.x, max(c.y, c.z));
  if (lo < 0.0) c = l + (c - l) * l / (l - lo);
  if (hi > 1.0) c = l + (c - l) * (1.0 - l) / (hi - l);
  return c;
}
float sat(vec3 c) { return max(c.x, max(c.y, c.z)) - min(c.x, min(c.y, c.z)); }
vec3 withSat(vec3 c, float s) { float lo = min(c.x, min(c.y, c.z)), span = sat(c); return span > 0.0 ? (c - lo) * s / span : vec3(0.0); }

/// b is what is there, s what comes on it. In the order of the format's own list
float mixedOne(uint how, float b, float s) {
  switch (how) {
    case 1u: return b * s;
    case 2u: return b + s - b * s;
    case 3u: return b <= 0.5 ? 2.0 * b * s : 1.0 - 2.0 * (1.0 - b) * (1.0 - s);
    case 4u: return min(b, s);
    case 5u: return max(b, s);
    case 6u: return b <= 0.0 ? 0.0 : s >= 1.0 ? 1.0 : min(1.0, b / (1.0 - s));
    case 7u: return b >= 1.0 ? 1.0 : s <= 0.0 ? 0.0 : 1.0 - min(1.0, (1.0 - b) / s);
    case 8u: return s <= 0.5 ? 2.0 * b * s : 1.0 - 2.0 * (1.0 - b) * (1.0 - s);
    case 9u: return s <= 0.5 ? b - (1.0 - 2.0 * s) * b * (1.0 - b) : b + (2.0 * s - 1.0) * ((b <= 0.25 ? ((16.0 * b - 12.0) * b + 4.0) * b : sqrt(b)) - b);
    case 10u: return abs(b - s);
    case 11u: return b + s - 2.0 * b * s;
  }
  return s;
}
vec3 mixed(uint how, vec3 b, vec3 s) {
  switch (how) {
    case 12u: return withLum(withSat(s, sat(b)), lum(b));
    case 13u: return withLum(withSat(b, sat(s)), lum(b));
    case 14u: return withLum(s, lum(b));
    case 15u: return withLum(b, lum(s));
  }
  return vec3(mixedOne(how, b.x, s.x), mixedOne(how, b.y, s.y), mixedOne(how, b.z, s.z));
}

/// `s` over `b`, both multiplied by their alpha
vec4 over(uint how, vec4 b, vec4 s) {
  if (how == 0u) return s + b * (1.0 - s.w);
  vec3 cb = b.w > 0.0 ? clamp(b.xyz / b.w, 0.0, 1.0) : vec3(0.0), cs = s.w > 0.0 ? clamp(s.xyz / s.w, 0.0, 1.0) : vec3(0.0);
  return vec4(s.xyz * (1.0 - b.w) + b.xyz * (1.0 - s.w) + s.w * b.w * mixed(how, cb, cs), s.w + b.w * (1.0 - s.w));
}
)shade";
