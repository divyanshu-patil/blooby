/**
 * The iPhone's view, Metal and all, in a window on this Mac (Catalyst): for whoever has no iPhone to hand. The simulator draws with CoreGraphics, so it never runs that part.
 *   sh test/mac.sh window .build/Window.app && .build/Window.app/Contents/MacOS/Window picture.png $(ls example/characters/?*.blooby)
 * Shows 1, 10 and 30 of them, five seconds each, puts them away, and once more, to see the memory come back. Prints frames, main-thread time and memory; leaves a picture of ten.
 */
#import <UIKit/UIKit.h>
#import <mach/mach.h>

#include <algorithm>
#include <vector>

#import "../ios/shared/include/BloobyCanvas.h"

static double megabytes() {
  task_vm_info_data_t info; mach_msg_type_number_t n = TASK_VM_INFO_COUNT;
  return task_info(mach_task_self(), TASK_VM_INFO, reinterpret_cast<task_info_t>(&info), &n) == KERN_SUCCESS ? info.phys_footprint / 1048576. : 0;
}
static double cpu() { timespec t; clock_gettime(CLOCK_THREAD_CPUTIME_ID, &t); return t.tv_sec * 1e3 + t.tv_nsec / 1e6; }
static double at(std::vector<double> v, double p) { if (v.empty()) return 0; std::sort(v.begin(), v.end()); return v[std::min(v.size() - 1, static_cast<size_t>(p * v.size()))]; }

@interface Stage : UIViewController @end
@implementation Stage {
  std::vector<double> _gaps; double _last, _cpu; CADisplayLink *_link; NSUInteger _loaded, _failed;
}
- (void)viewDidAppear:(BOOL)animated {
  [super viewDidAppear:animated];
  self.view.backgroundColor = UIColor.whiteColor;
  _link = [CADisplayLink displayLinkWithTarget:self selector:@selector(tick:)];
  const float top = UIScreen.mainScreen.maximumFramesPerSecond;
  _link.preferredFrameRateRange = CAFrameRateRangeMake(30, top, top);
  [_link addToRunLoop:NSRunLoop.mainRunLoop forMode:NSRunLoopCommonModes];
  printf("screen %.0f Hz, scale %.0f, nothing on it: %.1f MB\n", top, UIScreen.mainScreen.scale, megabytes()); fflush(stdout);
  [self show:0];
}
- (void)tick:(CADisplayLink *)link { if (_last) _gaps.push_back((link.timestamp - _last) * 1000); _last = link.timestamp; }
- (void)show:(int)step {
  const int counts[] = {1, 10, 30, 0, 30, 0, 10};
  NSArray<NSString *> *args = NSProcessInfo.processInfo.arguments;
  for (UIView *v in self.view.subviews) [v removeFromSuperview];
  const int n = counts[step], across = n == 1 ? 1 : n == 10 ? 4 : 6; const CGFloat side = n == 1 ? 300 : n == 10 ? 160 : 100;
  _loaded = 0;
  for (int i = 0; i < n; i++) {
    BloobyCanvas *c = [[BloobyCanvas alloc] initWithFrame:CGRectMake(20 + (i % across) * side, 40 + (i / across) * side, side, side)];
    __weak Stage *weak = self;
    c.onTold = ^(NSString *type, NSString *name, NSString *detail) { Stage *me = weak; if (!me) return; if ([type isEqualToString:@"load"]) me->_loaded++; if ([type isEqualToString:@"error"]) { me->_failed++; printf("error %s: %s\n", name.UTF8String, detail.UTF8String); } };
    c.source = [NSURL fileURLWithPath:args[2 + i % (args.count - 2)]].absoluteString;
    [self.view addSubview:c];
  }
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, NSEC_PER_SEC), dispatch_get_main_queue(), ^{   // the first second is for files and shaders
    self->_gaps.clear(); self->_last = 0; self->_cpu = cpu(); const CFTimeInterval began = CACurrentMediaTime();
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 5 * NSEC_PER_SEC), dispatch_get_main_queue(), ^{
      const double took = CACurrentMediaTime() - began, usual = 1000. / UIScreen.mainScreen.maximumFramesPerSecond;
      const long late = std::count_if(self->_gaps.begin(), self->_gaps.end(), [&](double g) { return g > usual * 1.5; });
      printf("%2d shown, %lu loaded, %lu failed: %.1f frames a second, gap p50 %.2f p95 %.2f p99 %.2f ms, %ld late of %zu, main thread %.2f ms a frame, %.1f MB\n", n, self->_loaded, self->_failed, self->_gaps.size() / took, at(self->_gaps, .5), at(self->_gaps, .95), at(self->_gaps, .99), late, self->_gaps.size(), self->_gaps.empty() ? 0 : (cpu() - self->_cpu) / self->_gaps.size(), megabytes());
      fflush(stdout);
      if (step == 6) {
        UIGraphicsImageRenderer *r = [[UIGraphicsImageRenderer alloc] initWithBounds:self.view.bounds];
        [[r PNGDataWithActions:^(UIGraphicsImageRendererContext *) { [self.view drawViewHierarchyInRect:self.view.bounds afterScreenUpdates:NO]; }] writeToFile:args[1] atomically:YES];
      }
      if (step < 6) [self show:step + 1]; else exit(self->_failed ? 1 : 0);
    });
  });
}
@end

@interface App : UIResponder <UIApplicationDelegate, UIWindowSceneDelegate> @property(nonatomic, strong) UIWindow *window; @end
@implementation App
- (UISceneConfiguration *)application:(UIApplication *)app configurationForConnectingSceneSession:(UISceneSession *)session options:(UISceneConnectionOptions *)options {
  UISceneConfiguration *c = [UISceneConfiguration configurationWithName:nil sessionRole:session.role]; c.delegateClass = App.class; return c;
}
- (void)scene:(UIScene *)scene willConnectToSession:(UISceneSession *)session options:(UISceneConnectionOptions *)options {
  self.window = [[UIWindow alloc] initWithWindowScene:static_cast<UIWindowScene *>(scene)];
  self.window.rootViewController = [Stage new]; [self.window makeKeyAndVisible];
}
@end

int main(int argc, char **argv) { @autoreleasepool { if (argc < 3) return 2; return UIApplicationMain(argc, argv, nil, @"App"); } }
