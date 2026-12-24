#include "BloobyGL.hpp"

#include <algorithm>
#include <string>

#include "../../../../cpp/shade.hpp"
#ifdef __ANDROID__
#include <android/log.h>
#define SAY(...) __android_log_print(ANDROID_LOG_ERROR, "blooby", __VA_ARGS__)
#else
#include <cstdio>
#define SAY(...) (fprintf(stderr, __VA_ARGS__), fputc('\n', stderr))
#endif

using namespace blooby;

namespace {

constexpr int wide = 1024, rows = 10;   // of the picture the numbers are in, and of a Draw in it

#ifdef __APPLE__
const char* const version = "#version 410 core\n";
#else
const char* const version = "#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n";
#endif

const char* const first = R"glsl(
uniform sampler2D data; uniform int stopsAt; uniform vec2 size;
vec4 cell(int t) { return texelFetch(data, ivec2(t % 1024, t / 1024), 0); }
vec4 row(uint draw, int k) { return cell(int(draw) * 10 + k); }
#define STOPS
#define STOP_AT(i) cell(stopsAt + int(i) * 2).x
#define STOP_COLOR(i) cell(stopsAt + int(i) * 2 + 1)
)glsl";

const char* const edgeVertex = R"glsl(
layout(location = 0) in vec4 ab; layout(location = 1) in vec2 cut; layout(location = 2) in uint draw;
flat out vec2 a; flat out vec2 b; flat out vec2 to;
void main() {
  vec4 m = row(draw, 0), at = row(draw, 1);
  a = on(m, at.xy, ab.xy); b = on(m, at.xy, ab.zw); to = row(draw, 8).xy;
  gl_Position = vec4((edgeCorner(a, b, row(draw, 2), uint(gl_VertexID)) + to) / size * 2.0 - 1.0, 0.0, 1.0);
}
)glsl";
const char* const edgeFragment = R"glsl(
flat in vec2 a; flat in vec2 b; flat in vec2 to; layout(location = 0) out float much;
void main() { much = edgeArea(a, b, gl_FragCoord.xy - 0.5 - to); }
)glsl";

const char* const lineVertex = R"glsl(
layout(location = 0) in vec4 ab; layout(location = 1) in vec2 cut; layout(location = 2) in uint draw;
out vec2 v; flat out vec2 way; flat out vec2 across; flat out vec4 back; flat out vec2 cuts; flat out vec4 box;
void main() {
  vec4 m = row(draw, 0), at = row(draw, 1); vec2 to = row(draw, 8).xy;
  way = lineWay(ab.xy, ab.zw); across = vec2(length(ab.zw - ab.xy), at.z); back = lineBack(m); cuts = cut; box = row(draw, 2) + to.xyxy;
  vec2 p = lineCorner(ab.xy, ab.zw, cut, at.z, back, uint(gl_VertexID));
  v = p - ab.xy;
  gl_Position = vec4((on(m, at.xy, p) + to) / size * 2.0 - 1.0, 0.0, 1.0);
}
)glsl";
const char* const lineFragment = R"glsl(
in vec2 v; flat in vec2 way; flat in vec2 across; flat in vec4 back; flat in vec2 cuts; flat in vec4 box; layout(location = 0) out float much;
void main() {
  // what is next to it belongs to somebody else
  if (any(lessThan(gl_FragCoord.xy, box.xy)) || any(greaterThan(gl_FragCoord.xy, box.zw))) discard;
  much = lineArea(v, way, across, back, cuts);
}
)glsl";

const char* const coverVertex = R"glsl(
layout(location = 0) in uint draw;
uniform float down; flat out uint id;
void main() {
  id = draw;
  vec4 box = row(draw, 2);
  vec2 p = (vec2((gl_VertexID & 1) != 0 ? box.z : box.x, (gl_VertexID & 2) != 0 ? box.w : box.y) + row(draw, 8).zw) / size * 2.0 - 1.0;
  gl_Position = vec4(p.x, p.y * down, 0.0, 1.0);
}
)glsl";
const char* const coverFragment = R"glsl(
flat in uint id; layout(location = 0) out vec4 color;
uniform float down; uniform sampler2D covers; uniform sampler2D layer;
#ifdef BEHIND
uniform sampler2D behind; uniform vec2 origin;
#endif
float covered(uint draw, vec2 p) {
  vec4 box = row(draw, 2);
  if (any(lessThan(p, box.xy)) || any(greaterThan(p, box.zw))) return 0.0;
  float rule = row(draw, 1).w;
  return rule == 3.0 ? 1.0 : ruled(uint(rule), texelFetch(covers, ivec2(p + row(draw, 8).xy), 0).x);
}
void main() {
  vec4 to = row(id, 8), how = row(id, 7);
  vec2 p = vec2(gl_FragCoord.x, down < 0.0 ? size.y - gl_FragCoord.y : gl_FragCoord.y) - to.zw;
  float much = how.w != 0.0 ? 1.0 : covered(id, p);
  // it, and what clips it, and what clips that
  for (float c = how.z; c >= 0.0 && much > 0.0; c = row(uint(c), 7).z) much *= covered(uint(c), p);
  if (much <= 0.0) discard;
  color = row(id, 3);
  vec4 unit = row(id, 5);
  if (how.w != 0.0) color = texelFetch(layer, ivec2(p + row(id, 9).xy), 0) * color.w * much;
  else {
    if (unit.z > 0.0) { float a = color.w; color = ramp(uint(how.x), uint(how.y), along(uint(unit.z), row(id, 6), on(row(id, 4), unit.xy, p))); color.w *= a; }
    color.w *= much;
    color.xyz *= color.w;
  }
#ifdef BEHIND
  color = over(uint(unit.w), texelFetch(behind, ivec2(gl_FragCoord.xy - origin), 0), color);
#endif
}
)glsl";

GLuint shader(GLenum kind, std::initializer_list<const char*> text) {
  const GLuint s = glCreateShader(kind);
  std::vector<const char*> all(text);
  glShaderSource(s, static_cast<GLsizei>(all.size()), all.data(), nullptr);
  glCompileShader(s);
  GLint ok = 0;
  glGetShaderiv(s, GL_COMPILE_STATUS, &ok);
  if (!ok) { char why[2000] = ""; glGetShaderInfoLog(s, sizeof why, nullptr, why); SAY("shader: %s", why); }
  return s;
}

void look(GLuint texture) {
  glBindTexture(GL_TEXTURE_2D, texture);
  for (const GLenum k : {GL_TEXTURE_MIN_FILTER, GL_TEXTURE_MAG_FILTER}) glTexParameteri(GL_TEXTURE_2D, k, GL_NEAREST);
  for (const GLenum k : {GL_TEXTURE_WRAP_S, GL_TEXTURE_WRAP_T}) glTexParameteri(GL_TEXTURE_2D, k, GL_CLAMP_TO_EDGE);
}
void bind(int unit, GLuint texture) { glActiveTexture(static_cast<GLenum>(GL_TEXTURE0 + unit)); glBindTexture(GL_TEXTURE_2D, texture); }

}  // namespace

BloobyGL::Program BloobyGL::program(const char* vertex, const char* fragment, const char* more) {
  Program p;
  p.id = glCreateProgram();
  const GLuint v = shader(GL_VERTEX_SHADER, {version, more, first, BloobyShade, vertex}), f = shader(GL_FRAGMENT_SHADER, {version, more, first, BloobyShade, fragment});
  glAttachShader(p.id, v); glAttachShader(p.id, f); glLinkProgram(p.id); glDeleteShader(v); glDeleteShader(f);
  GLint ok = 0;
  glGetProgramiv(p.id, GL_LINK_STATUS, &ok);
  if (!ok) { char why[2000] = ""; glGetProgramInfoLog(p.id, sizeof why, nullptr, why); SAY("program: %s", why); glDeleteProgram(p.id); return {}; }
  glUseProgram(p.id);
  const char* const names[] = {"data", "covers", "layer", "behind"};
  for (int k = 0; k < 4; k++) glUniform1i(glGetUniformLocation(p.id, names[k]), k);
  p.size = glGetUniformLocation(p.id, "size"); p.down = glGetUniformLocation(p.id, "down"); p.stops = glGetUniformLocation(p.id, "stopsAt"); p.origin = glGetUniformLocation(p.id, "origin");
  return p;
}

bool BloobyGL::open() {
  static_assert(sizeof(Row) == rows * 16 && sizeof(Piece) == 28, "the shaders read these as they lie");
  glGetIntegerv(GL_MAX_TEXTURE_SIZE, &biggest_);
  edge_ = program(edgeVertex, edgeFragment, ""); line_ = program(lineVertex, lineFragment, ""); cover_ = program(coverVertex, coverFragment, ""); blend_ = program(coverVertex, coverFragment, "#define BEHIND\n");
  glGenVertexArrays(1, &array_); glGenBuffers(1, &pieces_); glGenBuffers(1, &quads_); glGenTextures(3, data_);
  for (const GLuint t : data_) look(t);
  // half a number for each pixel is what the covers are added up in: every GPU of the last ten years can draw into that
  return edge_.id && line_.id && cover_.id && blend_.id && fit(covers_, GL_R16F, 64, 64);
}

void BloobyGL::rest() {
  for (Picture* p : {&covers_, &layers_[0], &layers_[1], &layers_[2], &layers_[3], &behind_}) { glDeleteTextures(1, &p->texture); glDeleteFramebuffers(1, &p->frame); *p = {}; }
}

/// At least this big. What was in it is gone when it was not
bool BloobyGL::fit(Picture& p, GLenum kind, int w, int h) {
  if (p.texture && p.width >= w && p.height >= h) return true;
  p.width = std::max(p.width, w); p.height = std::max(p.height, h);
  if (!p.texture) { glGenTextures(1, &p.texture); glGenFramebuffers(1, &p.frame); }
  glActiveTexture(GL_TEXTURE0);
  look(p.texture);
  const bool half = kind == GL_R16F;
  glTexImage2D(GL_TEXTURE_2D, 0, static_cast<GLint>(kind), p.width, p.height, 0, half ? GL_RED : GL_RGBA, half ? GL_HALF_FLOAT : GL_UNSIGNED_BYTE, nullptr);
  glBindFramebuffer(GL_FRAMEBUFFER, p.frame);
  glFramebufferTexture2D(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D, p.texture, 0);
  return glCheckFramebufferStatus(GL_FRAMEBUFFER) == GL_FRAMEBUFFER_COMPLETE;
}

/// On the first shelf it fits and does not waste, or on a new one
bool BloobyGL::Shelves::put(int w, int h, int& x, int& y) {
  for (auto& r : rows) if (r.height >= h && r.height <= h * 3 / 2 + 8 && r.x + w <= width) { x = r.x; y = r.y; r.x += w; return true; }
  if (w > width || used + h > height) return false;
  rows.push_back({used, h, w}); x = 0; y = used; used += h;
  return true;
}

/// Its cover, and those of the clips it is under, in this turn's picture. False when that is full
bool BloobyGL::place(const Mesh& mesh, uint32_t draw) {
  for (int64_t k = draw; k >= 0; k = static_cast<int64_t>(rows_[static_cast<size_t>(k)].clip)) {
    const size_t i = static_cast<size_t>(k);
    if (placed_[i] == turn_) continue;
    Row& r = rows_[i];
    if (r.rule != 3 && r.end == 0) {
      int x = 0, y = 0;
      if (!room_.put(static_cast<int>(r.box[2] - r.box[0]), static_cast<int>(r.box[3] - r.box[1]), x, y)) return false;
      r.cover[0] = static_cast<float>(x) - r.box[0]; r.cover[1] = static_cast<float>(y) - r.box[1];
      const Range& g = ranges_[i];
      auto& to = g.line ? lines_ : edges_;
      to.insert(to.end(), mesh.pieces.begin() + g.first, mesh.pieces.begin() + g.first + g.count);
    }
    placed_[i] = turn_;
  }
  return true;
}

void BloobyGL::draw(const Mesh& mesh, GLuint target, int width, int height, bool down) {
  const size_t n = mesh.draws.size();
  if (rows_.size() < n) { rows_.resize(n); ranges_.resize(n); placed_.resize(n); }
  std::fill(placed_.begin(), placed_.end(), 0u); std::fill(ranges_.begin(), ranges_.end(), Range{});
  room_.clear(std::max(most_, width), std::max(most_, height)); turn_ = 1;
  edges_.clear(); lines_.clear();
  for (auto& l : into_) l.clear();
  for (auto& s : layerRoom_) s.clear(std::max(width, 256), biggest_);
  uint32_t slots[Mesh::clips] = {};
  float shift[Mesh::layers + 1][2] = {};
  glDisable(GL_DEPTH_TEST); glDisable(GL_SCISSOR_TEST); glDisable(GL_CULL_FACE); glDisable(GL_DITHER);
  glBindVertexArray(array_);

  // where each layer goes: known before anything is drawn, so that it is all there from the first turn on
  for (size_t i = 0; i < n; i++) {
    const Draw& d = mesh.draws[i];
    if (static_cast<Quad>(d.kind) != Quad::begin) continue;
    int x = 0, y = 0;
    // ponytail: more layers than the tallest picture this GPU has can hold share its first place
    layerRoom_[d.layer - 1].put(static_cast<int>(d.box[2] - d.box[0]), static_cast<int>(d.box[3] - d.box[1]), x, y);
    rows_[i].target[0] = static_cast<float>(x) - d.box[0]; rows_[i].target[1] = static_cast<float>(y) - d.box[1];
  }
  glClearColor(0, 0, 0, 0);
  for (int k = 0; k < Mesh::layers; k++) {
    const Shelves& s = layerRoom_[k];
    if (!s.used) continue;
    if (!fit(layers_[k], GL_RGBA8, s.width, std::min(biggest_, (s.used + 255) / 256 * 256))) SAY("no room for the layers");
    glBindFramebuffer(GL_FRAMEBUFFER, layers_[k].frame); glClear(GL_COLOR_BUFFER_BIT);
  }
  glBindFramebuffer(GL_FRAMEBUFFER, target); glClear(GL_COLOR_BUFFER_BIT);

  for (const Step& s : mesh.steps) {
    if (s.kind == Quad::edge || s.kind == Quad::line) { ranges_[mesh.pieces[s.first].draw] = {s.first, s.count, s.kind == Quad::line}; continue; }
    for (uint32_t i = s.first; i < s.first + s.count; i++) {
      const Draw& d = mesh.draws[i];
      const Quad kind = static_cast<Quad>(d.kind);
      if (kind == Quad::begin) { std::copy_n(rows_[i].target, 2, shift[d.layer]); continue; }
      Row& r = rows_[i];
      std::copy_n(d.m, 4, r.m); std::copy_n(d.at, 2, r.at); std::copy_n(d.box, 4, r.box); std::copy_n(d.color, 4, r.color); std::copy_n(d.unit, 4, r.unit); std::copy_n(d.unitAt, 2, r.unitAt); std::copy_n(d.axis, 4, r.axis);
      r.half = d.half; r.rule = static_cast<float>(d.rule); r.gradient = static_cast<float>(d.gradient); r.blend = static_cast<float>(d.blend); r.stop = static_cast<float>(d.stop); r.stops = static_cast<float>(d.stops);
      r.clip = d.clip < 0 ? -1 : static_cast<float>(slots[d.clip]);
      r.end = kind == Quad::end;
      std::copy_n(shift[d.into], 2, r.target); std::copy_n(shift[d.layer], 2, r.source);
      if (kind == Quad::clip) { slots[d.slot] = i; continue; }
      if (!place(mesh, i)) {
        flush(mesh, target, width, height, down);
        // it and all it is clipped by, each as big as the view: as much room as there is, then
        if (!place(mesh, i)) { edges_.clear(); lines_.clear(); turn_++; room_.clear(room_.width, biggest_); if (!place(mesh, i)) { SAY("too much in one place"); continue; } }
      }
      into_[d.into].push_back(i);
    }
  }
  flush(mesh, target, width, height, down);
}

void BloobyGL::flush(const Mesh& mesh, GLuint target, int width, int height, bool down) {
  // the numbers: every Draw, then the stops of the gradients
  const size_t from = mesh.draws.size() * rows, cells = from + mesh.stops.size() * 2, high = std::max<size_t>(1, (cells + wide - 1) / wide);
  static thread_local std::vector<float> all;
  all.resize(high * wide * 4);
  if (!mesh.draws.empty()) std::copy_n(reinterpret_cast<const float*>(rows_.data()), from * 4, all.begin());
  for (size_t k = 0; k < mesh.stops.size(); k++) { const Stop& s = mesh.stops[k]; const float cell[8] = {s.at, 0, 0, 0, s.r, s.g, s.b, s.a}; std::copy_n(cell, 8, all.begin() + static_cast<std::ptrdiff_t>((from + k * 2) * 4)); }
  now_ = (now_ + 1) % 3;
  bind(0, data_[now_]);
  glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA32F, wide, static_cast<GLsizei>(high), 0, GL_RGBA, GL_FLOAT, all.data());
  for (const Program* p : {&cover_, &blend_}) { glUseProgram(p->id); glUniform1i(p->stops, static_cast<GLint>(from)); }

  // 1: the covers
  if (!edges_.empty() || !lines_.empty()) {
    // in steps, so that one that grows a little does not make it anew on every frame
    if (!fit(covers_, GL_R16F, room_.width, std::min(room_.height, (room_.used + 255) / 256 * 256))) SAY("no room for the covers");
    bind(0, data_[now_]);
    glBindFramebuffer(GL_FRAMEBUFFER, covers_.frame);
    glViewport(0, 0, covers_.width, covers_.height);
    glClearColor(0, 0, 0, 0); glClear(GL_COLOR_BUFFER_BIT);
    glBindBuffer(GL_ARRAY_BUFFER, pieces_);
    const size_t edges = edges_.size() * sizeof(Piece), lines = lines_.size() * sizeof(Piece);
    glBufferData(GL_ARRAY_BUFFER, static_cast<GLsizeiptr>(edges + lines), nullptr, GL_STREAM_DRAW);
    glBufferSubData(GL_ARRAY_BUFFER, 0, static_cast<GLsizeiptr>(edges), edges_.data());
    glBufferSubData(GL_ARRAY_BUFFER, static_cast<GLintptr>(edges), static_cast<GLsizeiptr>(lines), lines_.data());
    for (GLuint k = 0; k < 3; k++) { glEnableVertexAttribArray(k); glVertexAttribDivisor(k, 1); }
    glEnable(GL_BLEND); glBlendFunc(GL_ONE, GL_ONE);
    const auto go = [&](const Program& p, size_t at, size_t count, GLenum how) {
      if (!count) return;
      const auto to = [&](size_t by) { return reinterpret_cast<const void*>(at + by); };
      glVertexAttribPointer(0, 4, GL_FLOAT, GL_FALSE, sizeof(Piece), to(0)); glVertexAttribPointer(1, 2, GL_FLOAT, GL_FALSE, sizeof(Piece), to(16)); glVertexAttribIPointer(2, 1, GL_UNSIGNED_INT, sizeof(Piece), to(24));
      glUseProgram(p.id); glUniform2f(p.size, static_cast<float>(covers_.width), static_cast<float>(covers_.height));
      glBlendEquation(how);
      glDrawArraysInstanced(GL_TRIANGLE_STRIP, 0, 4, static_cast<GLsizei>(count));
    };
    go(edge_, 0, edges_.size(), GL_FUNC_ADD);
    go(line_, edges, lines_.size(), GL_MAX);
    glBlendEquation(GL_FUNC_ADD);
  }

  // 2: the layers, the innermost first
  glDisableVertexAttribArray(1); glDisableVertexAttribArray(2);
  glEnableVertexAttribArray(0); glVertexAttribDivisor(0, 1);
  GLuint inside = 0;
  for (int k = Mesh::layers; k > 0; k--) {
    Picture& p = layers_[k - 1];
    if (!layerRoom_[k - 1].used) continue;
    glBindFramebuffer(GL_FRAMEBUFFER, p.frame);
    glViewport(0, 0, p.width, p.height);
    paint(mesh, into_[k], inside, p.width, p.height, false);
    inside = p.texture;
  }

  // 3: the picture
  glBindFramebuffer(GL_FRAMEBUFFER, target);
  glViewport(0, 0, width, height);
  paint(mesh, into_[0], inside, width, height, down);

  turn_++;
  room_.clear(room_.width, room_.height); edges_.clear(); lines_.clear();
  for (auto& l : into_) l.clear();
}

/// The boxes of a list, in order, into what is bound
void BloobyGL::paint(const Mesh& mesh, const std::vector<uint32_t>& list, GLuint layer, int width, int height, bool down) {
  if (list.empty()) return;
  GLint target = 0;
  glGetIntegerv(GL_FRAMEBUFFER_BINDING, &target);
  bind(1, covers_.texture); bind(2, layer); bind(0, data_[now_]);
  glBindBuffer(GL_ARRAY_BUFFER, quads_);
  glBufferData(GL_ARRAY_BUFFER, static_cast<GLsizeiptr>(list.size() * 4), list.data(), GL_STREAM_DRAW);
  for (size_t at = 0; at < list.size();) {
    const bool mixes = mesh.draws[list[at]].blend != 0;
    size_t to = at + 1;
    // one that mixes with what is behind it needs a copy of that
    while (!mixes && to < list.size() && mesh.draws[list[to]].blend == 0) to++;
    const Program& p = mixes ? blend_ : cover_;
    glUseProgram(p.id);
    glUniform2f(p.size, static_cast<float>(width), static_cast<float>(height)); glUniform1f(p.down, down ? -1 : 1);
    if (mixes) {
      const Row& r = rows_[list[at]];
      const int w = static_cast<int>(r.box[2] - r.box[0]), h = static_cast<int>(r.box[3] - r.box[1]), x = static_cast<int>(r.box[0] + r.target[0]), top = static_cast<int>(r.box[1] + r.target[1]), y = down ? height - top - h : top;
      fit(behind_, GL_RGBA8, w, h);
      glBindFramebuffer(GL_FRAMEBUFFER, static_cast<GLuint>(target));
      bind(3, behind_.texture);
      glCopyTexSubImage2D(GL_TEXTURE_2D, 0, 0, 0, x, y, w, h);
      bind(0, data_[now_]);
      glUniform2f(p.origin, static_cast<float>(x), static_cast<float>(y));
      glDisable(GL_BLEND);
    } else { glEnable(GL_BLEND); glBlendFunc(GL_ONE, GL_ONE_MINUS_SRC_ALPHA); }
    glVertexAttribIPointer(0, 1, GL_UNSIGNED_INT, 4, reinterpret_cast<const void*>(at * 4));
    glDrawArraysInstanced(GL_TRIANGLE_STRIP, 0, 4, static_cast<GLsizei>(to - at));
    at = to;
  }
}
