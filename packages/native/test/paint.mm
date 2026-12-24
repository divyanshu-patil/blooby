// What an iPhone draws, on a Mac.
//   paint bench size file.blooby…       how long a frame takes, on the CPU (up to handing it over) and on the GPU
//   paint compare size file.blooby…     every state against CoreGraphics: the most a pixel is off, and how many are off by a lot, over grey
//   paint against size in/ file.blooby…  the same, of what test/gl.cpp drew, here or on a phone
//   paint shots size out/ file.blooby   a PNG of every state
#import <Foundation/Foundation.h>
#import <ImageIO/ImageIO.h>

#include <chrono>
#include <cstdio>
#include <fstream>
#include <iterator>

#include "../cpp/player.hpp"
#import "../ios/shared/BloobyMetal.h"
#import "../ios/shared/BloobyPainter.h"

using namespace blooby;

static double nowUs() { return std::chrono::duration<double, std::micro>(std::chrono::steady_clock::now().time_since_epoch()).count(); }

int main(int argc, char** argv) {
  @autoreleasepool {
    if (argc < 4) return 2;
    const std::string what = argv[1];
    const size_t size = static_cast<size_t>(atoi(argv[2])), row = size * 4;
    const double side = static_cast<double>(size);
    BloobyMetal* gpu = BloobyMetal::shared();
    if (!gpu) { printf("[]\n"); return 0; }
    MTLTextureDescriptor* how = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatBGRA8Unorm width:size height:size mipmapped:NO];
    how.usage = MTLTextureUsageRenderTarget; how.storageMode = MTLStorageModeShared;
    id<MTLTexture> texture = [gpu->device() newTextureWithDescriptor:how];
    std::vector<uint8_t> cg(row * size), metal(row * size);
    CGColorSpaceRef space = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
    CGContextRef ctx = CGBitmapContextCreate(cg.data(), size, size, 8, row, space, static_cast<uint32_t>(kCGImageAlphaPremultipliedFirst) | static_cast<uint32_t>(kCGBitmapByteOrder32Little));
    // what was drawn elsewhere is only read here
    const bool read = what == "against", compares = read || what == "compare";
    const int from = read || what == "shots" ? 4 : 3;
    printf("[");
    for (int f = from; f < argc; f++) {
      std::ifstream in(argv[f], std::ios::binary);
      const std::vector<uint8_t> bytes{std::istreambuf_iterator<char>(in), {}};
      const Loaded got = load(bytes.data(), bytes.size());
      if (!got.doc) return 1;
      Player p(got.doc);
      Instance& it = p.instance();
      Scene& scene = p.scene();
      Mesh mesh;
      BloobyPainter painter;
      p.resize(side, side);
      const Mat v = p.view();
      const auto draw = [&](bool wait) {
        scene.build(it, nullptr);
        mesh.learn(scene.updates); if (compares) painter.learn(scene.updates);
        scene.taken();
        mesh.build(scene.ops, v, side, side);
        if (!read) { gpu->begin(); gpu->draw(mesh, texture); gpu->end(wait); }
      };
      const std::vector<State> none, &states = got.doc->layers.empty() ? none : got.doc->layers[0].states;
      std::vector<double> times, gpus;
      if (f > from) printf(",");
      printf("{\"name\":\"%s\"", got.doc->name.c_str());
      if (compares) printf(",\"states\":[");
      for (size_t s = 0; s < std::max<size_t>(1, states.size()); s++) {
        const std::string name = states.empty() ? "" : states[s].name;
        if (!name.empty()) it.go(name);
        for (int k = 0; k < 57; k++) {
          it.tick(1000.0 / 60);
          if (what != "bench" || k % 3) continue;
          const double t = nowUs();
          draw(false);
          times.push_back(nowUs() - t);
          [NSThread sleepForTimeInterval:0.004];
          gpus.push_back(gpu->gpuMs() * 1000);
        }
        if (what == "bench") continue;
        draw(true);
        if (read) {
          std::ifstream(std::string(argv[3]) + "/" + got.doc->name + "-" + std::to_string(s) + ".rgba", std::ios::binary).read(reinterpret_cast<char*>(metal.data()), static_cast<std::streamsize>(metal.size()));
          for (size_t i = 0; i < metal.size(); i += 4) std::swap(metal[i], metal[i + 2]);
        } else [texture getBytes:metal.data() bytesPerRow:row fromRegion:MTLRegionMake2D(0, 0, size, size) mipmapLevel:0];
        if (what == "shots") {
          cg = metal;
          CGImageRef image = CGBitmapContextCreateImage(ctx);
          CGImageDestinationRef out = CGImageDestinationCreateWithURL((__bridge CFURLRef)[NSURL fileURLWithPath:[NSString stringWithFormat:@"%s/%s-%s.png", argv[3], got.doc->name.c_str(), name.c_str()]], CFSTR("public.png"), 1, nullptr);
          CGImageDestinationAddImage(out, image, nullptr); CGImageDestinationFinalize(out);
          CFRelease(out); CGImageRelease(image);
          continue;
        }
        CGContextSaveGState(ctx);
        CGContextClearRect(ctx, CGRectMake(0, 0, side, side));
        CGContextTranslateCTM(ctx, 0, side); CGContextScaleCTM(ctx, 1, -1);
        CGContextConcatCTM(ctx, {v[0], v[1], v[2], v[3], v[4], v[5]});
        painter.paint(ctx, scene.ops);
        CGContextRestoreGState(ctx);
        int most = 0, off = 0;
        size_t where = 0;
        for (size_t i = 0; i < cg.size(); i += 4) for (size_t k = 0; k < 3; k++) {
          const int d = std::abs((metal[i + k] + 127 * (255 - metal[i + 3]) / 255) - (cg[i + k] + 127 * (255 - cg[i + 3]) / 255));
          if (d > most) { most = d; where = i / 4; }
          if (d > 24) off++;
        }
        printf("%s{\"state\":\"%s\",\"most\":%d,\"at\":[%zu,%zu],\"off\":%d}", s ? "," : "", name.c_str(), most, where % size, where / size, off);
      }
      const auto at = [](std::vector<double>& l, double q) { std::sort(l.begin(), l.end()); return l[static_cast<size_t>(q * static_cast<double>(l.size() - 1))]; };
      if (what == "bench") printf(",\"steps\":%zu,\"pieces\":%zu,\"cpuP50\":%.0f,\"cpuP99\":%.0f,\"gpuP50\":%.0f", mesh.steps.size(), mesh.pieces.size(), at(times, 0.5), at(times, 0.99), at(gpus, 0.5));
      printf(compares ? "]}" : "}");
    }
    printf("]\n");
  }
  return 0;
}
