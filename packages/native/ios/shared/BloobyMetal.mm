#import <Foundation/Foundation.h>

#include <atomic>
#include <cstring>

#import "BloobyMetal.h"
#import "BloobyShaders.h"

using blooby::Quad;

static_assert(sizeof(blooby::Draw) == 144 && sizeof(blooby::Piece) == 28 && sizeof(blooby::Stop) == 20, "the shaders read these as they lie");

// picture, how much is covered, clips, four layers
static const MTLPixelFormat formats[] = {MTLPixelFormatBGRA8Unorm, MTLPixelFormatR16Float, MTLPixelFormatRGBA8Unorm, MTLPixelFormatRGBA8Unorm, MTLPixelFormatRGBA8Unorm, MTLPixelFormatRGBA8Unorm, MTLPixelFormatRGBA8Unorm};

BloobyMetal* BloobyMetal::shared() {
  static BloobyMetal* one = [] { auto* m = new BloobyMetal(); return m->open() ? m : nullptr; }();
  return one;
}

void BloobyMetal::warm() { dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{ shared(); }); }

bool BloobyMetal::open() {
  device_ = MTLCreateSystemDefaultDevice();
  if (!device_) return false;
  queue_ = [device_ newCommandQueue];
  NSError* error = nil;
  id<MTLLibrary> library = [device_ newLibraryWithSource:[NSString stringWithFormat:@"%@%s%@", BloobyFirst, BloobyShade, BloobyLast] options:nil error:&error];
  if (!library) { NSLog(@"[blooby] %@", error); return false; }
  const auto pipeline = [&](NSString* vertex, NSString* fragment, int blend) {
    MTLRenderPipelineDescriptor* d = [MTLRenderPipelineDescriptor new];
    d.vertexFunction = [library newFunctionWithName:vertex]; d.fragmentFunction = [library newFunctionWithName:fragment];
    for (NSUInteger k = 0; k < 7; k++) { d.colorAttachments[k].pixelFormat = formats[k]; if (blend && k != 1) d.colorAttachments[k].writeMask = MTLColorWriteMaskNone; }
    if (blend) {
      MTLRenderPipelineColorAttachmentDescriptor* a = d.colorAttachments[1];
      a.blendingEnabled = YES; a.sourceRGBBlendFactor = a.destinationRGBBlendFactor = MTLBlendFactorOne;
      a.rgbBlendOperation = blend == 1 ? MTLBlendOperationAdd : MTLBlendOperationMax;
    }
    NSError* why = nil;
    id<MTLRenderPipelineState> made = [device_ newRenderPipelineStateWithDescriptor:d error:&why];
    if (!made) NSLog(@"[blooby] %@: %@", fragment, why);
    return made;
  };
  edge_ = pipeline(@"edgeQuad", @"edgePixel", 1); line_ = pipeline(@"lineQuad", @"linePixel", 2); cover_ = pipeline(@"coverQuad", @"cover", 0);
  free_ = dispatch_semaphore_create(3);
  return edge_ && line_ && cover_;
}

bool BloobyMetal::begin() {
  if (dispatch_semaphore_wait(free_, DISPATCH_TIME_NOW) != 0) return false;
  at_ = (at_ + 1) % 3; arenas_[at_].used = 0;
  return true;
}

/// Into this frame's buffer; `nil` never comes back, a bigger one is made when it is full. What is drawn already keeps the old one alive
size_t BloobyMetal::put(const void* bytes, size_t size) {
  Arena& a = arenas_[at_];
  const size_t from = (a.used + 255) & ~static_cast<size_t>(255);
  memcpy(static_cast<uint8_t*>(a.buffer.contents) + from, bytes, size);
  a.used = from + size;
  return from;
}

void BloobyMetal::draw(const blooby::Mesh& mesh, id<MTLTexture> into) {
  const NSUInteger w = into.width, h = into.height;
  if (!frame_) frame_ = [queue_ commandBuffer];
  if (!tile_[0] || tile_[0].width < w || tile_[0].height < h) {
    MTLTextureDescriptor* d = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:formats[1] width:MAX(w, tile_[0].width) height:MAX(h, tile_[0].height) mipmapped:NO];
    d.usage = MTLTextureUsageRenderTarget; d.storageMode = MTLStorageModeMemoryless;
    for (int k = 0; k < 6; k++) { d.pixelFormat = formats[k + 1]; tile_[k] = [device_ newTextureWithDescriptor:d]; }
  }
  MTLRenderPassDescriptor* pass = [MTLRenderPassDescriptor renderPassDescriptor];
  pass.renderTargetWidth = w; pass.renderTargetHeight = h;
  pass.colorAttachments[0].texture = into; pass.colorAttachments[0].loadAction = MTLLoadActionClear; pass.colorAttachments[0].storeAction = MTLStoreActionStore; pass.colorAttachments[0].clearColor = MTLClearColorMake(0, 0, 0, 0);
  for (NSUInteger k = 0; k < 6; k++) { pass.colorAttachments[k + 1].texture = tile_[k]; pass.colorAttachments[k + 1].loadAction = k ? MTLLoadActionDontCare : MTLLoadActionClear; pass.colorAttachments[k + 1].storeAction = MTLStoreActionDontCare; }
  id<MTLRenderCommandEncoder> e = [frame_ renderCommandEncoderWithDescriptor:pass];
  const size_t pieces = mesh.pieces.size() * sizeof(blooby::Piece), draws = mesh.draws.size() * sizeof(blooby::Draw), stops = mesh.stops.size() * sizeof(blooby::Stop);
  if (!mesh.steps.empty()) {
    Arena& a = arenas_[at_];
    const size_t need = a.used + pieces + draws + stops + 1024;
    if (need > a.buffer.length) { a.buffer = [device_ newBufferWithLength:need * 3 / 2 options:MTLResourceStorageModeShared | MTLResourceCPUCacheModeWriteCombined]; a.used = 0; }
    const float size[2] = {static_cast<float>(w), static_cast<float>(h)};
    [e setVertexBuffer:a.buffer offset:put(mesh.pieces.data(), pieces) atIndex:0];
    const size_t at = put(mesh.draws.data(), draws);
    [e setVertexBuffer:a.buffer offset:at atIndex:1]; [e setFragmentBuffer:a.buffer offset:at atIndex:1];
    [e setVertexBytes:size length:sizeof size atIndex:2];
    [e setFragmentBuffer:a.buffer offset:put(mesh.stops.data(), stops) atIndex:3];
    for (const blooby::Step& s : mesh.steps) {
      [e setRenderPipelineState:s.kind == Quad::edge ? edge_ : s.kind == Quad::line ? line_ : cover_];
      [e drawPrimitives:MTLPrimitiveTypeTriangleStrip vertexStart:0 vertexCount:4 instanceCount:s.count baseInstance:s.first];
    }
  }
  [e endEncoding];
}

void BloobyMetal::end(bool wait) {
  if (!frame_) { dispatch_semaphore_signal(free_); return; }
  dispatch_semaphore_t done = free_;
  std::atomic<double>* ms = &gpuMs_;
  [frame_ addCompletedHandler:^(id<MTLCommandBuffer> b) { *ms = (b.GPUEndTime - b.GPUStartTime) * 1000; if (b.error) NSLog(@"[blooby] %@", b.error); dispatch_semaphore_signal(done); }];
  [frame_ commit];
  if (wait) [frame_ waitUntilCompleted];
  frame_ = nil;
}
