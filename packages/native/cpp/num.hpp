#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <initializer_list>

// a * b + c in one step is a different number from the browser's two, so it is off wherever this is included
#pragma STDC FP_CONTRACT OFF

/// Arithmetic as JavaScript does it. The reference is runtime.js, so where C++ and JS differ, JS is right.
namespace blooby {

using Mat = std::array<double, 6>;
constexpr Mat same{1, 0, 0, 1, 0, 0};
constexpr double pi = 3.14159265358979323846;

/// Math.round: halves go up, below zero too
inline double jsRound(double v) { const double f = std::floor(v); return v - f >= 0.5 ? f + 1 : f; }
inline double r2(double v) { return jsRound(v * 100) / 100; }
inline double r3(double v) { return jsRound(v * 1000) / 1000; }
inline double r4(double v) { return jsRound(v * 1e4) / 1e4; }
inline double unit(double v) { return std::min(1.0, std::max(0.0, v)); }

/// Math.hypot as V8 has it: scaled by the larger side, with the rounding error carried along
inline double hypot(double x, double y) {
  x = std::fabs(x); y = std::fabs(y);
  const double most = std::max(x, y);
  if (most == 0) return 0;
  double sum = 0, lost = 0;
  for (double v : {x, y}) { const double n = v / most, add = n * n - lost, next = sum + add; lost = (next - sum) - add; sum = next; }
  return std::sqrt(sum) * most;
}

inline Mat times(const Mat& a, const Mat& b) {
  return {a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]};
}

}  // namespace blooby
