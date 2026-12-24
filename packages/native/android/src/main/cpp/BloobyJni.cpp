// What com.bloobynative.BloobyEngine calls. The character lives on the main thread, as on iOS; what it looks like is handed to
// the one thread that draws, which has a copy of its own, so neither waits for the other.
#include <EGL/egl.h>
#include <android/native_window_jni.h>
#include <jni.h>

#include <atomic>
#include <condition_variable>
#include <deque>
#include <functional>
#include <memory>
#include <mutex>
#include <thread>

#include "../../../../cpp/player.hpp"
#include "BloobyGL.hpp"

using namespace blooby;

namespace {

/// One frame, on its way from the thread it was made on to the one that draws it
struct Frame { std::vector<int32_t> updates, ops; Mat to = same; int width = 0, height = 0; bool fresh = false, forget = false; };

/// Where one character is drawn. `frame` is shared, under its lock; the rest is the drawing thread's
struct Surface {
  std::mutex lock; Frame frame;
  Frame now; Mesh mesh; ANativeWindow* window = nullptr; EGLSurface egl = EGL_NO_SURFACE;
};

class Painter {
 public:
  static Painter& shared() { static auto* one = new Painter; return *one; }

  /// Its window, or none. Asked for, not waited for: a window outlives the view it was in for as long as somebody holds it
  void window(std::shared_ptr<Surface> s, ANativeWindow* w) { post([this, s = std::move(s), w] { attach(*s, w); }); }
  /// Draws what has a new frame
  void draw(std::vector<std::shared_ptr<Surface>> all) { post([this, all = std::move(all)] { for (const auto& s : all) paint(*s); }); }
  /// Whether there is a GPU that can. Known after the first of them has asked for one
  bool able() const { return able_; }

 private:
  std::mutex lock_; std::condition_variable more_; std::deque<std::function<void()>> jobs_;
  EGLDisplay display_ = EGL_NO_DISPLAY; EGLConfig config_ = nullptr; EGLContext context_ = EGL_NO_CONTEXT; EGLSurface none_ = EGL_NO_SURFACE;
  BloobyGL gl_; int windows_ = 0; std::atomic<bool> able_{true};

  Painter() { std::thread([this] { run(); }).detach(); }
  void post(std::function<void()> job) { { const std::lock_guard hold(lock_); jobs_.push_back(std::move(job)); } more_.notify_one(); }
  void run() {
    pthread_setname_np(pthread_self(), "blooby");
    able_ = open();
    for (;;) {
      std::function<void()> job;
      { std::unique_lock hold(lock_); more_.wait(hold, [&] { return !jobs_.empty(); }); job = std::move(jobs_.front()); jobs_.pop_front(); }
      job();
    }
  }
  bool open() {
    display_ = eglGetDisplay(EGL_DEFAULT_DISPLAY);
    const EGLint want[] = {EGL_RENDERABLE_TYPE, 0x40 /* ES 3 */, EGL_SURFACE_TYPE, EGL_WINDOW_BIT | EGL_PBUFFER_BIT, EGL_RED_SIZE, 8, EGL_GREEN_SIZE, 8, EGL_BLUE_SIZE, 8, EGL_ALPHA_SIZE, 8, EGL_NONE};
    const EGLint three[] = {EGL_CONTEXT_CLIENT_VERSION, 3, EGL_NONE}, small[] = {EGL_WIDTH, 1, EGL_HEIGHT, 1, EGL_NONE};
    EGLint n = 0;
    if (!eglInitialize(display_, nullptr, nullptr) || !eglChooseConfig(display_, want, &config_, 1, &n) || !n) return false;
    context_ = eglCreateContext(display_, config_, EGL_NO_CONTEXT, three);
    none_ = eglCreatePbufferSurface(display_, config_, small);
    return eglMakeCurrent(display_, none_, none_, context_) && gl_.open();
  }
  void attach(Surface& s, ANativeWindow* w) {
    if (s.egl != EGL_NO_SURFACE) { eglMakeCurrent(display_, none_, none_, context_); eglDestroySurface(display_, s.egl); s.egl = EGL_NO_SURFACE; windows_--; }
    if (s.window) ANativeWindow_release(s.window);
    s.window = w;
    if (w && able_) s.egl = eglCreateWindowSurface(display_, config_, w, nullptr);
    if (s.egl != EGL_NO_SURFACE) { windows_++; eglMakeCurrent(display_, s.egl, s.egl, context_); eglSwapInterval(display_, 0); }   // the screen's clock says when: thirty of them must not each wait for it
    // nobody is looking at any of them
    if (!windows_ && able_) gl_.rest();
  }
  void paint(Surface& s) {
    { const std::lock_guard hold(s.lock); if (!s.frame.fresh) return; std::swap(s.frame, s.now); s.frame.updates.clear(); s.frame.fresh = s.frame.forget = false; }
    if (s.now.forget) s.mesh.forget();
    s.mesh.learn(s.now.updates);
    if (s.egl == EGL_NO_SURFACE || !eglMakeCurrent(display_, s.egl, s.egl, context_)) return;
    s.mesh.build(s.now.ops, s.now.to, s.now.width, s.now.height);
    gl_.draw(s.mesh, 0, s.now.width, s.now.height, true);
    eglSwapBuffers(display_, s.egl);
  }
};

/// What a view holds on to
struct Canvas {
  std::unique_ptr<Player> player;
  std::shared_ptr<Surface> surface = std::make_shared<Surface>();
  double x = 0, y = 0, density = 1; int width = 0, height = 0;   ///< where the surface begins in the view, in its units; and how big it is, in pixels
  bool forget = false;
};
/// Those with something new since the last time they were all drawn. The main thread's
std::vector<std::shared_ptr<Surface>>& waiting() { static auto* all = new std::vector<std::shared_ptr<Surface>>; return *all; }

Canvas& of(jlong c) { return *reinterpret_cast<Canvas*>(c); }

// As bytes, both ways: what JNI calls UTF-8 is not, once somebody has an emoji in a name
std::string text(JNIEnv* env, jbyteArray b) { std::string s(static_cast<size_t>(env->GetArrayLength(b)), 0); env->GetByteArrayRegion(b, 0, static_cast<jsize>(s.size()), reinterpret_cast<jbyte*>(s.data())); return s; }
jbyteArray bytes(JNIEnv* env, const std::string& s) { const auto n = static_cast<jsize>(s.size()); jbyteArray b = env->NewByteArray(n); if (b) env->SetByteArrayRegion(b, 0, n, reinterpret_cast<const jbyte*>(s.data())); return b; }

using Held = std::shared_ptr<const Doc>;

}  // namespace

#define ENGINE(type, name) extern "C" JNIEXPORT type JNICALL Java_com_bloobynative_BloobyEngine_##name

ENGINE(jlong, create)(JNIEnv*, jobject) { return reinterpret_cast<jlong>(new Canvas); }
ENGINE(void, destroy)(JNIEnv*, jobject, jlong c) { Painter::shared().window(of(c).surface, nullptr); delete &of(c); }

/// One that was read before and is still in use, or 0
ENGINE(jlong, find)(JNIEnv* env, jobject, jbyteArray uri) { auto d = Library::find(text(env, uri)); return d ? reinterpret_cast<jlong>(new Held(std::move(d))) : 0; }
/// Reads one, on any thread. `why` is told its code and message when it is not one
ENGINE(jlong, read)(JNIEnv* env, jobject, jbyteArray uri, jbyteArray file, jobjectArray why) {
  const std::string all = text(env, file);
  const Loaded got = Library::load(text(env, uri), reinterpret_cast<const uint8_t*>(all.data()), all.size());
  if (got.doc) return reinterpret_cast<jlong>(new Held(got.doc));
  env->SetObjectArrayElement(why, 0, bytes(env, got.code)); env->SetObjectArrayElement(why, 1, bytes(env, got.message));
  return 0;
}
/// Whoever asked for it has gone
ENGINE(void, drop)(JNIEnv*, jobject, jlong doc) { delete reinterpret_cast<Held*>(doc); }

/// The character from `find` or `read`, or with 0 nothing. What it says of itself is for "load"
ENGINE(jbyteArray, show)(JNIEnv* env, jobject, jlong c, jlong doc, jdouble width, jdouble height, jboolean still, jbyteArray setup) {
  Canvas& v = of(c);
  v.forget = true;
  if (!doc) { v.player = nullptr; return nullptr; }
  const std::unique_ptr<Held> d(reinterpret_cast<Held*>(doc));
  v.player = std::make_unique<Player>(*d);
  v.player->setStill(still); v.player->resize(width, height); v.player->setup(readAsks(text(env, setup)));
  return bytes(env, v.player->doc().name + '\x1c' + v.player->about());
}
ENGINE(jboolean, able)(JNIEnv*, jobject) { return Painter::shared().able(); }

ENGINE(void, setup)(JNIEnv* env, jobject, jlong c, jbyteArray lines) { if (of(c).player) of(c).player->setup(readAsks(text(env, lines))); }
ENGINE(jboolean, call)(JNIEnv* env, jobject, jlong c, jbyteArray line) {
  const auto asks = readAsks(text(env, line));
  return of(c).player && !asks.empty() && of(c).player->call(asks[0]);
}
ENGINE(void, resize)(JNIEnv*, jobject, jlong c, jdouble width, jdouble height) { if (of(c).player) of(c).player->resize(width, height); }
ENGINE(void, still)(JNIEnv*, jobject, jlong c, jboolean on) { if (of(c).player) of(c).player->setStill(on); }
ENGINE(void, rest)(JNIEnv*, jobject, jlong c) { if (of(c).player) of(c).player->rest(); }
ENGINE(void, redraw)(JNIEnv*, jobject, jlong c) { if (of(c).player) of(c).player->redraw(); }

ENGINE(jboolean, down)(JNIEnv*, jobject, jlong c, jdouble x, jdouble y) { return of(c).player && of(c).player->down(x, y); }
ENGINE(void, move)(JNIEnv*, jobject, jlong c, jdouble x, jdouble y) { if (of(c).player) of(c).player->move(x, y); }
ENGINE(void, up)(JNIEnv*, jobject, jlong c) { if (of(c).player) of(c).player->up(); }

/// Moves on to `ms`. 1: there is something new to draw, 2: it needs more frames
ENGINE(jint, frame)(JNIEnv*, jobject, jlong c, jdouble ms) {
  Player* p = of(c).player.get();
  if (!p) return 0;
  const bool fresh = p->frame(ms);
  return (fresh ? 1 : 0) | (p->running() || p->refreshing() ? 2 : 0);
}
/// x y w h of what there is to see, in the view's units
ENGINE(void, reach)(JNIEnv* env, jobject, jlong c, jdoubleArray to) { if (of(c).player) env->SetDoubleArrayRegion(to, 0, 4, of(c).player->reach().data()); }

/// Where it is drawn: `x`, `y` in the view and its density, and the size in pixels. Null takes it away
ENGINE(void, surface)(JNIEnv* env, jobject, jlong c, jobject surface, jdouble x, jdouble y, jdouble density, jint width, jint height) {
  Canvas& v = of(c);
  v.x = x; v.y = y; v.density = density; v.width = width; v.height = height;
  Painter::shared().window(v.surface, surface ? ANativeWindow_fromSurface(env, surface) : nullptr);
}
/// Hands over the frame it is at. `flush` draws all that were handed over
ENGINE(void, draw)(JNIEnv*, jobject, jlong c) {
  Canvas& v = of(c);
  if (!v.player) return;
  const Mat m = v.player->view();
  Scene& scene = v.player->scene();
  const std::lock_guard hold(v.surface->lock);
  Frame& f = v.surface->frame;
  if (std::exchange(v.forget, false)) { f.updates.clear(); f.forget = true; }
  // one that was not drawn in time is left out, but not what it taught
  f.updates.insert(f.updates.end(), scene.updates.begin(), scene.updates.end());
  scene.taken();
  f.ops = scene.ops; f.width = v.width; f.height = v.height;
  f.to = {m[0] * v.density, 0, 0, m[3] * v.density, (m[4] - v.x) * v.density, (m[5] - v.y) * v.density};
  if (!std::exchange(f.fresh, true)) waiting().push_back(v.surface);
}
ENGINE(void, flush)(JNIEnv*, jobject) { if (!waiting().empty()) Painter::shared().draw(std::exchange(waiting(), {})); }

/// What it has to tell, or null: \x1c between type, name and detail, \x1d between one and the next
ENGINE(jbyteArray, told)(JNIEnv* env, jobject, jlong c) {
  if (!of(c).player) return nullptr;
  std::string all;
  of(c).player->drain([&](const char* type, const std::string& name, const std::string& detail) { if (!all.empty()) all += '\x1d'; all += type; all += '\x1c'; all += name; all += '\x1c'; all += detail; });
  return all.empty() ? nullptr : bytes(env, all);
}
