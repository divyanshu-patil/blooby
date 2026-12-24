#pragma once
#import <UIKit/UIKit.h>

NS_ASSUME_NONNULL_BEGIN

/// A character on the screen. React Native's component and NitroUI's view are each a few lines round one of these.
/// Main thread only.
@interface BloobyCanvas : UIView

/// Where its .blooby file is: file:, http(s):, data: with it inside, or the name of one in the app
@property(nonatomic, copy, nullable) NSString *source;
/// What it is told to be, as lines (cpp/player.hpp says what can be in them). Only what is new in it is done
@property(nonatomic, copy, nullable) NSString *setup;
/// type, name, detail: load, error, state, event, tap, loop, complete
@property(nonatomic, copy, nullable) void (^onTold)(NSString *type, NSString *name, NSString *detail);

/// One thing asked of it now. NO when it has no such state, input or colour, or is not loaded yet
- (BOOL)call:(NSString *)op name:(NSString *)name text:(NSString *)text x:(double)x y:(double)y;
/// Nothing in it, as when it was made: for hosts that use a view again
- (void)clear;

@end

NS_ASSUME_NONNULL_END
