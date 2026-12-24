// What an Android phone draws: on this Mac, or on the phone itself (test/android.sh), which is where it matters.
//   gl draw size out/ file.blooby…    every state, as rows of red green blue alpha
//   gl turns size out/ file.blooby…   the same with as little room as there can be, so that it takes many turns
//   gl bench size file.blooby…        how long a frame takes, up to when the GPU is done with it
#include <chrono>
#include <cstdio>
#include <fstream>
#include <iterator>

#include "../android/src/main/cpp/BloobyGL.hpp"
#include "../cpp/player.hpp"
#ifdef __APPLE__
#include <OpenGL/OpenGL.h>
#else
#include <EGL/egl.h>
#endif

using namespace blooby;

static bool context() {
#ifdef __APPLE__
  const CGLPixelFormatAttribute want[] = {kCGLPFAOpenGLProfile, static_cast<CGLPixelFormatAttribute>(kCGLOGLPVersion_GL4_Core), kCGLPFAAccelerated, static_cast<CGLPixelFormatAttribute>(0)};
  CGLPixelFormatObj format = nullptr; GLint n = 0; CGLContextObj c = nullptr;
  return !CGLChoosePixelFormat(want, &format, &n) && format && !CGLCreateContext(format, nullptr, &c) && !CGLSetCurrentContext(c);
#else
  const EGLDisplay d = eglGetDisplay(EGL_DEFAULT_DISPLAY);
  const EGLint want[] = {EGL_RENDERABLE_TYPE, 0x40, EGL_SURFACE_TYPE, EGL_PBUFFER_BIT, EGL_RED_SIZE, 8, EGL_GREEN_SIZE, 8, EGL_BLUE_SIZE, 8, EGL_ALPHA_SIZE, 8, EGL_NONE}, three[] = {EGL_CONTEXT_CLIENT_VERSION, 3, EGL_NONE}, small[] = {EGL_WIDTH, 1, EGL_HEIGHT, 1, EGL_NONE};
  EGLConfig config; EGLint n = 0;
  if (!eglInitialize(d, nullptr, nullptr) || !eglChooseConfig(d, want, &config, 1, &n) || !n) return false;
  const EGLSurface s = eglCreatePbufferSurface(d, config, small);
  return eglMakeCurrent(d, s, s, eglCreateContext(d, config, EGL_NO_CONTEXT, three));
#endif
}

int main(int argc, char** argv) {
  if (argc < 4) return 2;
  const bool bench = std::string(argv[1]) == "bench";
  const int size = atoi(argv[2]);
  BloobyGL gl(std::string(argv[1]) == "turns" ? 64 : 2048);
  // no GPU, or not one for this: said, and not taken for a pass
  if (!context() || !gl.open()) { printf("[]\n"); return 0; }
  GLuint texture = 0, frame = 0;
  glGenTextures(1, &texture); glBindTexture(GL_TEXTURE_2D, texture); glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA8, size, size, 0, GL_RGBA, GL_UNSIGNED_BYTE, nullptr);
  glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_NEAREST);
  glGenFramebuffers(1, &frame); glBindFramebuffer(GL_FRAMEBUFFER, frame); glFramebufferTexture2D(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D, texture, 0);
  std::vector<uint8_t> pixels(static_cast<size_t>(size) * static_cast<size_t>(size) * 4);
  printf("[");
  for (int f = bench ? 3 : 4; f < argc; f++) {
    std::ifstream in(argv[f], std::ios::binary);
    const std::vector<uint8_t> bytes{std::istreambuf_iterator<char>(in), {}};
    const Loaded got = load(bytes.data(), bytes.size());
    if (!got.doc) return 1;
    Player p(got.doc);
    Mesh mesh;
    p.resize(size, size);
    const auto draw = [&] { p.scene().build(p.instance(), nullptr); mesh.learn(p.scene().updates); p.scene().taken(); mesh.build(p.scene().ops, p.view(), size, size); gl.draw(mesh, frame, size, size, false); };
    const std::vector<State> none, &states = got.doc->layers.empty() ? none : got.doc->layers[0].states;
    std::vector<double> cpu, all;
    for (size_t s = 0; s < std::max<size_t>(1, states.size()); s++) {
      if (!states.empty()) p.instance().go(states[s].name);
      for (int k = 0; k < 57; k++) {
        p.instance().tick(1000.0 / 60);
        if (!bench || k % 3) continue;
        const auto t = std::chrono::steady_clock::now();
        const auto since = [&] { return std::chrono::duration<double, std::micro>(std::chrono::steady_clock::now() - t).count(); };
        draw(); cpu.push_back(since()); glFinish(); all.push_back(since());
      }
      if (bench) continue;
      draw();
      glBindFramebuffer(GL_FRAMEBUFFER, frame);
      glReadPixels(0, 0, size, size, GL_RGBA, GL_UNSIGNED_BYTE, pixels.data());
      std::ofstream(std::string(argv[3]) + "/" + got.doc->name + "-" + std::to_string(s) + ".rgba", std::ios::binary).write(reinterpret_cast<const char*>(pixels.data()), static_cast<std::streamsize>(pixels.size()));
    }
    const auto at = [](std::vector<double>& l, double q) { std::sort(l.begin(), l.end()); return l[static_cast<size_t>(q * static_cast<double>(l.size() - 1))]; };
    printf("%s{\"name\":\"%s\"", f > (bench ? 3 : 4) ? "," : "", got.doc->name.c_str());
    if (bench) printf(",\"cpuP50\":%.0f,\"cpuP99\":%.0f,\"allP50\":%.0f,\"allP99\":%.0f", at(cpu, 0.5), at(cpu, 0.99), at(all, 0.5), at(all, 0.99));
    printf("}");
  }
  printf("]\n");
  if (const GLenum e = glGetError()) { fprintf(stderr, "OpenGL says %x\n", e); return 1; }
  return 0;
}
