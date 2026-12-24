// Printed from packages/studio/src/puppet/binary.ts. Do not edit: change the table there and run
//   pnpm --filter @blooby/studio exec vitest run src/puppet/binary.test.ts -u
#pragma once
#include <cstdint>
namespace blooby::schema {
constexpr uint8_t version = 1;
constexpr uint32_t header = 20, needs = 0, maxBytes = 16777216, maxParts = 4096, maxPoints = 1000000, maxDepth = 64;
namespace part { enum : uint32_t { id = 1, p = 2, at = 3, pv = 4, rot = 5, s = 6, o = 7, lift = 8, w = 9, d = 10, v = 11, c = 12, box = 13, len = 14, tip = 15, hose = 16, pins = 17, pin = 18, on = 19, look = 20, lag = 21, swing = 22, move = 23, late = 24, limit = 25, drive = 26, blink = 27, aim = 28, copy = 29, ik = 30, chain = 31, mix = 32, skin = 33, sw = 34, sg = 35, held = 36, tap = 37, grab = 38, show = 39, f = 40, l = 41, lw = 42, cap = 43, dash = 44, trim = 45, blend = 46, cut = 47, mask = 48, st = 49, ov = 50, z = 51 }; }
namespace input { enum : uint32_t { n = 1, t = 2, a = 3, b = 4, v = 5, k = 6, o = 7 }; }
namespace clip { enum : uint32_t { n = 1, ms = 2, loop = 3, k = 4 }; }
namespace state { enum : uint32_t { n = 1, p = 2, c = 3, ms = 4, for_ = 5, then = 6, mix = 7, emit = 8 }; }
namespace move { enum : uint32_t { f = 1, to = 2, w = 3, mix = 4 }; }
namespace layer { enum : uint32_t { n = 1, states = 2, moves = 3 }; }
namespace blink { enum : uint32_t { every = 1, close = 2, open = 3, double_ = 4 }; }
namespace pointer { enum : uint32_t { follow = 1, touch = 2, sensitivity = 3, amount = 4, smooth = 5, near = 6 }; }
namespace doc { enum : uint32_t { n = 1, w = 2, h = 3, bg = 4, cols = 5, names = 6, parts = 7, tree = 8, ch = 9, in = 10, poses = 11, clips = 12, layers = 13, blink = 14, ptr = 15 }; }
enum class Ease : uint8_t { io, linear, hold, in, out, back, elastic, bounce, curve };
enum class Blend : uint8_t { normal, multiply, screen, overlay, darken, lighten, color_dodge, color_burn, hard_light, soft_light, difference, exclusion, hue, saturation, color, luminosity };
enum class Cap : uint8_t { round, butt, square };
}
