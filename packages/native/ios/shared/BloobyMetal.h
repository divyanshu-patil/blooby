#pragma once
#import <Metal/Metal.h>

#ifdef __cplusplus
#include <atomic>

#include "../../cpp/mesh.hpp"

/// Draws a `blooby::Mesh` in one pass. What it takes besides the picture itself (how much an outline covers, clips, layers) is
/// in the GPU's tile memory for the time of the pass and never in RAM. One for the whole app.
class BloobyMetal {
 public:
  /// nullptr where there is no GPU that can. The first call compiles the shaders, a few hundredths of a second: call `warm` early
  static BloobyMetal* shared();
  static void warm();

  id<MTLDevice> device() const { return device_; }
  /// Frames are begun, drawn into as often as there are pictures, none is fine too, and ended. False when the GPU is three behind: skip this one
  bool begin();
  void draw(const blooby::Mesh& mesh, id<MTLTexture> into);
  void present(id<MTLDrawable> drawable) { [frame_ presentDrawable:drawable]; }
  void end(bool wait = false);
  /// how long the GPU took over the last frame it finished, in ms
  double gpuMs() const { return gpuMs_; }

 private:
  BloobyMetal() = default;
  bool open();
  struct Arena { id<MTLBuffer> buffer = nil; size_t used = 0; };
  size_t put(const void* bytes, size_t size);

  id<MTLDevice> device_ = nil;
  id<MTLCommandQueue> queue_ = nil;
  id<MTLRenderPipelineState> edge_ = nil, line_ = nil, cover_ = nil;
  id<MTLTexture> tile_[6] = {};
  id<MTLCommandBuffer> frame_ = nil;
  dispatch_semaphore_t free_ = nullptr;
  Arena arenas_[3]; int at_ = 0;
  std::atomic<double> gpuMs_{0};
};
#endif
