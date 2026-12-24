#import "BloobyView.h"

#import <react/renderer/components/BloobyNativeSpec/ComponentDescriptors.h>
#import <react/renderer/components/BloobyNativeSpec/EventEmitters.h>
#import <react/renderer/components/BloobyNativeSpec/Props.h>
#import <react/renderer/components/BloobyNativeSpec/RCTComponentViewHelpers.h>

#import "../shared/include/BloobyCanvas.h"

using namespace facebook::react;

/// React Native's component round a BloobyCanvas, and nothing more
@interface BloobyView () <RCTBloobyViewViewProtocol>
@end

@implementation BloobyView {
  BloobyCanvas *_canvas;
}

+ (ComponentDescriptorProvider)componentDescriptorProvider { return concreteComponentDescriptorProvider<BloobyViewComponentDescriptor>(); }

- (instancetype)initWithFrame:(CGRect)frame {
  if ((self = [super initWithFrame:frame])) {
    _props = std::make_shared<const BloobyViewProps>();
    _canvas = [[BloobyCanvas alloc] initWithFrame:self.bounds];
    self.contentView = _canvas;
  }
  return self;
}

/// Once its props and whom to tell are both here: one that is loaded already says so at once
- (void)finalizeUpdates:(RNComponentViewUpdateMask)mask {
  [super finalizeUpdates:mask];
  const auto &props = static_cast<const BloobyViewProps &>(*_props);
  if (!_canvas.onTold) {
    __weak BloobyView *weak = self;
    _canvas.onTold = ^(NSString *type, NSString *name, NSString *detail) {
      BloobyView *me = weak;
      if (me && me->_eventEmitter) static_cast<const BloobyViewEventEmitter &>(*me->_eventEmitter).onTold({type.UTF8String, name.UTF8String, detail.UTF8String});
    };
  }
  _canvas.setup = [NSString stringWithUTF8String:props.setup.c_str()];
  _canvas.source = [NSString stringWithUTF8String:props.source.c_str()];
}

- (void)prepareForRecycle {
  [super prepareForRecycle];
  [_canvas clear];
}

- (void)handleCommand:(const NSString *)name args:(const NSArray *)args { RCTBloobyViewHandleCommand(self, name, args); }
- (void)call:(NSString *)op name:(NSString *)name text:(NSString *)text x:(double)x y:(double)y { [_canvas call:op name:name text:text x:x y:y]; }

@end
