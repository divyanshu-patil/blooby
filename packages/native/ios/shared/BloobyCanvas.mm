#import "include/BloobyCanvas.h"

#import <QuartzCore/QuartzCore.h>

#include <vector>

#include "../../cpp/player.hpp"
#if TARGET_OS_SIMULATOR
// the simulator's GPU cannot read what it has just drawn; every iPhone's can. This draws the same, more slowly
#import "BloobyPainter.h"
#else
#import "BloobyMetal.h"
#endif

using namespace blooby;

static NSString *text(const std::string &s) { return [[NSString alloc] initWithBytes:s.data() length:s.size() encoding:NSUTF8StringEncoding] ?: @""; }

@interface BloobyCanvas ()
/// One frame of the screen. NO when it needs no more of them
- (BOOL)frame:(double)ms;
- (double)fps;
@end

// ---------------------------------------------------------------------------

/// One clock for all of them: they move together, and are drawn in one go. It stands still when none of them moves
@interface BloobyClock : NSObject
+ (instancetype)shared;
- (void)add:(BloobyCanvas *)canvas;
- (void)remove:(BloobyCanvas *)canvas;
@end

@implementation BloobyClock {
  NSHashTable<BloobyCanvas *> *_all;
  CADisplayLink *_link;
}

+ (instancetype)shared { static BloobyClock *one = [BloobyClock new]; return one; }

- (instancetype)init {
  if ((self = [super init])) {
    _all = [NSHashTable weakObjectsHashTable];
    _link = [CADisplayLink displayLinkWithTarget:self selector:@selector(tick:)];
    _link.paused = YES;
    [_link addToRunLoop:NSRunLoop.mainRunLoop forMode:NSRunLoopCommonModes];
    NSNotificationCenter *center = NSNotificationCenter.defaultCenter;
    [center addObserver:self selector:@selector(rest) name:UIApplicationDidEnterBackgroundNotification object:nil];
    [center addObserver:self selector:@selector(wake) name:UIApplicationWillEnterForegroundNotification object:nil];
  }
  return self;
}

- (void)add:(BloobyCanvas *)canvas { [_all addObject:canvas]; [self wake]; }
- (void)remove:(BloobyCanvas *)canvas { [_all removeObject:canvas]; if (!_all.anyObject) _link.paused = YES; }
// the GPU is not ours to use in the background
- (void)rest { _link.paused = YES; }

- (void)wake {
  if (!_all.anyObject || UIApplication.sharedApplication.applicationState == UIApplicationStateBackground) return;
  // as often as the one that asks for most, and with none asking as often as the screen can
  double most = 0;
  for (BloobyCanvas *c in _all) { const double fps = [c fps]; if (fps <= 0) { most = 0; break; } most = MAX(most, fps); }
  const float top = UIScreen.mainScreen.maximumFramesPerSecond, want = most > 0 ? MIN(static_cast<float>(most), top) : top;
  _link.preferredFrameRateRange = CAFrameRateRangeMake(MIN(30, want), want, want);
  _link.paused = NO;
}

- (void)tick:(CADisplayLink *)link {
#if !TARGET_OS_SIMULATOR
  BloobyMetal *gpu = BloobyMetal::shared();
  // three frames behind: this one is left out, and the next makes up for the time
  if (!gpu || !gpu->begin()) return;
#endif
  const double ms = link.targetTimestamp * 1000;
  NSMutableArray<BloobyCanvas *> *done = nil;
  for (BloobyCanvas *c in _all.allObjects) if (![c frame:ms]) { if (!done) done = [NSMutableArray new]; [done addObject:c]; }
#if !TARGET_OS_SIMULATOR
  gpu->end();
#endif
  for (BloobyCanvas *c in done) [self remove:c];
}

@end

// ---------------------------------------------------------------------------

@implementation BloobyCanvas {
  std::unique_ptr<Player> _player;
#if TARGET_OS_SIMULATOR
  BloobyPainter _painter;
  CALayer *_surface;
#else
  Mesh _mesh;
  CAMetalLayer *_surface;
#endif
  CGRect _area;                       // of the surface, in this view: all of it, and more while the character reaches out of it
  NSUInteger _asked;                  // which load is the last one
  NSURLSessionDataTask *_task;
  NSHashTable<UIScrollView *> *_held; // what does not scroll while a part is dragged
  UITouch *_touch;
}

- (instancetype)initWithFrame:(CGRect)frame {
  if ((self = [super initWithFrame:frame])) {
#if TARGET_OS_SIMULATOR
    _surface = [CALayer layer];
#else
    BloobyMetal::warm();
    _surface = [CAMetalLayer layer];
    _surface.pixelFormat = MTLPixelFormatBGRA8Unorm;
    _surface.framebufferOnly = YES;
    CGColorSpaceRef space = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
    _surface.colorspace = space;
    CGColorSpaceRelease(space);
#endif
    _surface.opaque = NO;
    // it is where it is told to be, at once
    _surface.actions = @{@"position" : NSNull.null, @"bounds" : NSNull.null, @"contents" : NSNull.null, @"contentsScale" : NSNull.null, @"hidden" : NSNull.null};
    [self.layer addSublayer:_surface];
    self.opaque = NO;
    self.backgroundColor = UIColor.clearColor;
    [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(motion) name:UIAccessibilityReduceMotionStatusDidChangeNotification object:nil];
  }
  return self;
}

- (void)dealloc { [_task cancel]; }

- (void)clear {
  [_task cancel]; _task = nil; _asked++;
  [self letGo];
  _player = nullptr; _source = nil; _setup = nil; _onTold = nil; _touch = nil; _area = CGRectZero;
  _surface.hidden = YES;
#if TARGET_OS_SIMULATOR
  _painter.forget(); _surface.contents = nil;
#else
  _mesh.forget();
#endif
  [BloobyClock.shared remove:self];
}

// ---- its file

- (void)setSource:(NSString *)source {
  if (source == _source || [source isEqualToString:_source]) return;
  _source = [source copy];
  [_task cancel]; _task = nil;
  const NSUInteger asked = ++_asked;
  if (!source.length) return;
  const std::string uri = source.UTF8String;
  // another view has it already: here now, without a frame in between
  if (auto doc = Library::find(uri)) { [self show:doc]; return; }
  __weak BloobyCanvas *weak = self;
  void (^read)(NSData *, NSString *) = ^(NSData *data, NSString *why) {
    Loaded got;
    if (data) got = Library::load(uri, static_cast<const uint8_t *>(data.bytes), data.length); else { got.code = "not-found"; got.message = (why ?: @"there is no such file").UTF8String; }
    void (^then)(void) = ^{
      BloobyCanvas *me = weak;
      if (!me || me->_asked != asked) return;
      if (got.doc) [me show:got.doc]; else if (me.onTold) me.onTold(@"error", text(got.code), text(got.message));
    };
    if (NSThread.isMainThread) then(); else dispatch_async(dispatch_get_main_queue(), then);
  };
  NSURL *url = [NSURL URLWithString:source];
  if ([url.scheme hasPrefix:@"http"]) {
    _task = [NSURLSession.sharedSession dataTaskWithURL:url completionHandler:^(NSData *data, NSURLResponse *answer, NSError *error) {
      const NSInteger status = [answer isKindOfClass:NSHTTPURLResponse.class] ? static_cast<NSHTTPURLResponse *>(answer).statusCode : 200;
      if (error.code == NSURLErrorCancelled) return;
      read(status < 300 ? data : nil, error.localizedDescription ?: [NSString stringWithFormat:@"the server answered %ld", static_cast<long>(status)]);
    }];
    [_task resume];
    return;
  }
  if ([source hasPrefix:@"data:"]) {
    const NSUInteger at = [source rangeOfString:@","].location;
    // a few KB, so it is there before the first frame
    read(at == NSNotFound ? nil : [[NSData alloc] initWithBase64EncodedString:[source substringFromIndex:at + 1] options:0], @"it is not base64");
    return;
  }
  dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
    NSURL *file = url.isFileURL ? url : [NSBundle.mainBundle URLForResource:source.stringByDeletingPathExtension withExtension:source.pathExtension.length ? source.pathExtension : @"blooby"];
    NSError *error = nil;
    read(file ? [NSData dataWithContentsOfURL:file options:NSDataReadingMappedIfSafe error:&error] : nil, error.localizedDescription);
  });
}

- (void)show:(std::shared_ptr<const Doc>)doc {
  [self letGo];
  _player = std::make_unique<Player>(std::move(doc));
  _area = CGRectZero;
#if TARGET_OS_SIMULATOR
  _painter.forget();
#else
  _mesh.forget();
#endif
  _player->setStill(UIAccessibilityIsReduceMotionEnabled());
  _player->resize(self.bounds.size.width, self.bounds.size.height);
  _player->setup(readAsks((_setup ?: @"").UTF8String));
  if (self.onTold) self.onTold(@"load", text(_player->doc().name), text(_player->about()));
  [self wake];
}

- (void)setSetup:(NSString *)setup {
  if (setup == _setup || [setup isEqualToString:_setup]) return;
  _setup = [setup copy];
  if (_player) { _player->setup(readAsks((setup ?: @"").UTF8String)); [self wake]; }
}

- (BOOL)call:(NSString *)op name:(NSString *)name text:(NSString *)what x:(double)x y:(double)y {
  if (!_player) return NO;
  const bool ok = _player->call({op.UTF8String, name.UTF8String, what.UTF8String, x, y});
  [self wake];
  return ok;
}

// ---- when it moves

- (double)fps { return _player ? _player->fps() : 1; }
- (void)wake { if (_player && self.window) [BloobyClock.shared add:self]; }
- (void)motion { if (_player) { _player->setStill(UIAccessibilityIsReduceMotionEnabled()); [self wake]; } }

- (void)didMoveToWindow {
  [super didMoveToWindow];
  if (!self.window) { [BloobyClock.shared remove:self]; if (_player) _player->rest(); return; }
  if (_player) _player->redraw();
  [self wake];
}

- (void)layoutSubviews {
  [super layoutSubviews];
  if (!_player) return;
  _player->resize(self.bounds.size.width, self.bounds.size.height);
  [self wake];
}

- (BOOL)seen {
  if (self.hidden || self.bounds.size.width <= 0 || self.bounds.size.height <= 0) return NO;
  return CGRectIntersectsRect([self convertRect:CGRectIsEmpty(_area) ? self.bounds : _area toView:nil], self.window.bounds);
}

- (BOOL)frame:(double)ms {
  if (!_player || !self.window) return NO;
  // out of sight it rests, and comes back where it was. ponytail: a look at where it is on every frame, which is next to nothing
  if (![self seen]) { _player->rest(); return YES; }
  if (_player->frame(ms) && ![self draw]) _player->redraw();
  __weak BloobyCanvas *weak = self;
  _player->drain([&](const char *type, const std::string &name, const std::string &detail) { BloobyCanvas *me = weak; if (me.onTold) me.onTold(@(type), text(name), text(detail)); });
  return _player && (_player->running() || _player->refreshing());
}

- (BOOL)draw {
  const CGFloat scale = self.window.screen.scale;
  const auto r = _player->reach();
  CGRect need = CGRectMake(r[0], r[1], r[2], r[3]);
  if (!CGRectContainsRect(_area, need) || CGRectIsEmpty(_area)) {
    // in steps of an eighth, so that a hop makes it bigger once or twice and not on every frame
    const CGSize size = self.bounds.size;
    const CGFloat sx = MAX(1, size.width / 8), sy = MAX(1, size.height / 8);
    const CGFloat x0 = -ceil(-CGRectGetMinX(need) / sx) * sx, y0 = -ceil(-CGRectGetMinY(need) / sy) * sy, x1 = size.width + ceil((CGRectGetMaxX(need) - size.width) / sx) * sx, y1 = size.height + ceil((CGRectGetMaxY(need) - size.height) / sy) * sy;
    _area = CGRectUnion(CGRectIsEmpty(_area) ? self.bounds : _area, CGRectIntegral(CGRectMake(x0, y0, x1 - x0, y1 - y0)));
  }
  if (_area.size.width * scale > 8192 || _area.size.height * scale > 8192) _area = self.bounds;
  const CGSize pixels = CGSizeMake(round(_area.size.width * scale), round(_area.size.height * scale));
  if (pixels.width < 1 || pixels.height < 1) return YES;
  if (!CGRectEqualToRect(_surface.frame, _area)) _surface.frame = _area;
  _surface.contentsScale = scale; _surface.hidden = NO;
  const Mat v = _player->view();
  const Mat to = {v[0] * scale, 0, 0, v[3] * scale, (v[4] - _area.origin.x) * scale, (v[5] - _area.origin.y) * scale};
  Scene &scene = _player->scene();
#if TARGET_OS_SIMULATOR
  _painter.learn(scene.updates); scene.taken();
  CGColorSpaceRef space = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
  CGContextRef ctx = CGBitmapContextCreate(nullptr, static_cast<size_t>(pixels.width), static_cast<size_t>(pixels.height), 8, 0, space, static_cast<uint32_t>(kCGImageAlphaPremultipliedFirst) | static_cast<uint32_t>(kCGBitmapByteOrder32Little));
  CGColorSpaceRelease(space);
  if (!ctx) return NO;
  CGContextTranslateCTM(ctx, 0, pixels.height); CGContextScaleCTM(ctx, 1, -1);
  CGContextConcatCTM(ctx, {to[0], to[1], to[2], to[3], to[4], to[5]});
  _painter.paint(ctx, scene.ops);
  _surface.contents = CFBridgingRelease(CGBitmapContextCreateImage(ctx));
  CGContextRelease(ctx);
#else
  BloobyMetal *gpu = BloobyMetal::shared();
  if (!CGSizeEqualToSize(_surface.drawableSize, pixels)) _surface.drawableSize = pixels;
  if (!_surface.device) _surface.device = gpu->device();
  id<CAMetalDrawable> drawable = [_surface nextDrawable];
  if (!drawable) return NO;
  _mesh.learn(scene.updates); scene.taken();
  _mesh.build(scene.ops, to, pixels.width, pixels.height);
  gpu->draw(_mesh, drawable.texture);
  gpu->present(drawable);
#endif
  return YES;
}

// ---- a finger

- (void)touchesBegan:(NSSet<UITouch *> *)touches withEvent:(UIEvent *)event {
  [super touchesBegan:touches withEvent:event];
  if (_touch || !_player) return;
  _touch = touches.anyObject;
  const CGPoint p = [_touch locationInView:self];
  // what it has hold of is dragged, and the list it is in stays where it is
  if (_player->down(p.x, p.y)) {
    _held = [NSHashTable weakObjectsHashTable];
    for (UIView *v = self.superview; v; v = v.superview) if ([v isKindOfClass:UIScrollView.class]) { UIScrollView *s = static_cast<UIScrollView *>(v); if (s.scrollEnabled) { s.scrollEnabled = NO; [_held addObject:s]; } }
  }
  [self wake];
}
- (void)touchesMoved:(NSSet<UITouch *> *)touches withEvent:(UIEvent *)event {
  [super touchesMoved:touches withEvent:event];
  if (!_touch || ![touches containsObject:_touch] || !_player) return;
  const CGPoint p = [_touch locationInView:self];
  _player->move(p.x, p.y);
  [self wake];
}
- (void)touchesEnded:(NSSet<UITouch *> *)touches withEvent:(UIEvent *)event { [super touchesEnded:touches withEvent:event]; [self lift:touches]; }
- (void)touchesCancelled:(NSSet<UITouch *> *)touches withEvent:(UIEvent *)event { [super touchesCancelled:touches withEvent:event]; [self lift:touches]; }
- (void)lift:(NSSet<UITouch *> *)touches {
  if (!_touch || ![touches containsObject:_touch]) return;
  [self letGo];
  if (_player) { _player->up(); [self wake]; }
}
- (void)letGo {
  _touch = nil;
  for (UIScrollView *s in _held) s.scrollEnabled = YES;
  _held = nil;
}

@end
