#pragma once
#include <cstdio>
#include <map>
#include <string>

#include "../cpp/player.hpp"

/// The smallest renderer there can be: `Scene` to SVG. The tests draw it and the web player's own SVG with the same rasterizer
/// and want the same picture. A place to start from for a new platform, too.
namespace blooby::test {

class Svg {
 public:
  void take(Scene& s) { read(s.updates); s.taken(); }
  std::string draw(const Scene& s, double w, double h) { out_.clear(); defs_.clear(); open_.clear(); ids_ = 0; read(s.ops); return "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 " + n(w) + " " + n(h) + "\" width=\"" + n(w) + "\" height=\"" + n(h) + "\"><defs>" + defs_ + "</defs>" + out_ + "</svg>"; }

 private:
  struct Gradient { int kind; float at[4]; std::string stops; };
  std::map<int, std::string> paths_; std::map<int, Gradient> gradients_;
  std::string out_, defs_; std::vector<int> open_; int ids_ = 0;
  const std::vector<int32_t>* c_ = nullptr; size_t i_ = 0;

  static std::string n(double v) { char b[40]; std::snprintf(b, sizeof b, "%.9g", v); return b; }
  int cell() { return (*c_)[i_++]; }
  float f() { return std::bit_cast<float>(cell()); }
  std::string matrix() { std::string s = "matrix("; for (int k = 0; k < 6; k++) s += n(f()) + (k < 5 ? " " : ")"); return s; }
  static std::string rgb(float r, float g, float b) { const auto k = [](float v) { return std::to_string(static_cast<int>(v * 255 + 0.5f)); }; return "rgb(" + k(r) + "," + k(g) + "," + k(b) + ")"; }
  /// a paint, and how see-through it is by itself
  std::string paint(const char* what) {
    if (cell() == 0) { const float r = f(), g = f(), b = f(), a = f(); cell(); return std::string(" ") + what + "=\"" + rgb(r, g, b) + "\" " + what + "-opacity=\"" + n(a) + "\""; }
    const Gradient& g = gradients_[cell()];
    const std::string id = "g" + std::to_string(ids_++);
    const float x = f(), y = f(), w = f(), h = f();
    const std::string box = " gradientUnits=\"userSpaceOnUse\" gradientTransform=\"matrix(" + n(w) + " 0 0 " + n(h) + " " + n(x) + " " + n(y) + ")\"";
    defs_ += g.kind == 2 ? "<radialGradient id=\"" + id + "\" cx=\"0.5\" cy=\"0.5\" r=\"0.5\"" + box + ">" + g.stops + "</radialGradient>" : "<linearGradient id=\"" + id + "\" x1=\"" + n(g.at[0]) + "\" y1=\"" + n(g.at[1]) + "\" x2=\"" + n(g.at[2]) + "\" y2=\"" + n(g.at[3]) + "\"" + box + ">" + g.stops + "</linearGradient>";
    return std::string(" ") + what + "=\"url(#" + id + ")\"";
  }
  static std::string blend(int b) { static const char* all[] = {"normal", "multiply", "screen", "overlay", "darken", "lighten", "color-dodge", "color-burn", "hard-light", "soft-light", "difference", "exclusion", "hue", "saturation", "color", "luminosity"}; return b ? std::string(" style=\"mix-blend-mode:") + all[b] + "\"" : ""; }

  void read(const std::vector<int32_t>& cells) {
    c_ = &cells;
    for (i_ = 0; i_ < cells.size();) switch (static_cast<Op>(cell())) {
      case Op::end: return;
      case Op::path: {
        const int id = cell(), many = cell();
        std::vector<int> verbs;
        for (int k = 0; k < many; k++) verbs.push_back(cell());
        cell();
        std::string d;
        for (int v : verbs) { d += "MLCZ"[v]; for (int k = v == curveTo ? 6 : v == closePath ? 0 : 2; k; k--) d += n(f()) + " "; }
        paths_[id] = d;
        break;
      }
      case Op::gradient: {
        const int id = cell();
        Gradient g{cell(), {}, ""};
        for (float& v : g.at) v = f();
        for (int k = cell(); k; k--) { const float at = f(), r = f(), gr = f(), b = f(), a = f(); g.stops += "<stop offset=\"" + n(at) + "\" stop-color=\"" + rgb(r, gr, b) + "\" stop-opacity=\"" + n(a) + "\"/>"; }
        gradients_[id] = g;
        break;
      }
      case Op::save: open_.push_back(0); break;
      case Op::restore: for (int k = open_.back(); k >= 0; k--) if (k || !open_.back()) out_ += open_.back() ? "</g>" : ""; open_.pop_back(); break;
      case Op::layer: { const float a = f(); out_ += "<g opacity=\"" + n(a) + "\"" + blend(cell()) + ">"; i_ += 4; open_.push_back(1); break; }
      case Op::clip: { const int id = cell(), rule = cell(); const std::string c = "c" + std::to_string(ids_++); defs_ += "<clipPath id=\"" + c + "\"><path d=\"" + paths_[id] + "\"" + (rule ? " clip-rule=\"evenodd\"" : "") + " transform=\"" + matrix() + "\"/></clipPath>"; out_ += "<g clip-path=\"url(#" + c + ")\">"; open_.back()++; break; }
      case Op::fill: case Op::stroke: {
        const bool line = cells[i_ - 1] == static_cast<int>(Op::stroke);
        const std::string d = paths_[cell()], m = matrix();
        const float a = f();
        const std::string b = blend(cell()), p = paint(line ? "stroke" : "fill");
        out_ += "<path d=\"" + d + "\" transform=\"" + m + "\" opacity=\"" + n(a) + "\"" + b + p;
        if (line) {
          out_ += " fill=\"none\" stroke-linejoin=\"round\" stroke-width=\"" + n(f()) + "\"";
          static const char* caps[] = {"round", "butt", "square"};
          // one read a statement: in `a(cell()) + b(f())` a compiler may do the second first, and GCC on Linux does
          out_ += std::string(" stroke-linecap=\"") + caps[cell()] + "\"";
          out_ += " stroke-dashoffset=\"" + n(f()) + "\"";
          const int dashes = cell();
          if (dashes) { out_ += " stroke-dasharray=\""; for (int k = 0; k < dashes; k++) out_ += n(f()) + " "; out_ += "\""; }
        }
        out_ += "/>";
        break;
      }
      case Op::rect: { const float x = f(), y = f(), w = f(), h = f(); out_ += "<rect x=\"" + n(x) + "\" y=\"" + n(y) + "\" width=\"" + n(w) + "\" height=\"" + n(h) + "\"" + paint("fill") + "/>"; break; }
    }
  }
};

}  // namespace blooby::test
