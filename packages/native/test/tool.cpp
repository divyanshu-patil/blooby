// What the tests run: `tool play file.blooby < script` does what the script says and prints what came of it, a line of JSON each time it is asked.
// `tool bench file.blooby…` times it, `tool chew file.blooby` feeds it to the reader broken in thousands of ways.
#include <chrono>
#include <cstdlib>
#include <fstream>
#include <iostream>
#include <iterator>
#include <new>
#include <sstream>

#include <zlib.h>

#include "svg.hpp"

using namespace blooby;

static size_t taken = 0;
void* operator new(size_t n) { taken++; if (void* p = std::malloc(n ? n : 1)) return p; throw std::bad_alloc(); }
void operator delete(void* p) noexcept { std::free(p); }
void operator delete(void* p, size_t) noexcept { std::free(p); }

static std::vector<uint8_t> bytesOf(const char* path) { std::ifstream f(path, std::ios::binary); return {std::istreambuf_iterator<char>(f), {}}; }
static std::string n(double v) { char b[40]; std::snprintf(b, sizeof b, "%.17g", v); return b; }
template <class T, class F> static std::string all(const T& list, F f) { std::string s = "["; for (const auto& x : list) { if (s.size() > 1) s += ","; s += f(x); } return s + "]"; }
static std::string fill(const Fill& f) { return f.kind == Fill::none ? "null" : f.kind == Fill::gradient ? std::to_string(f.which) : "[" + n(f.color.r) + "," + n(f.color.g) + "," + n(f.color.b) + "," + n(f.color.a) + "]"; }

static std::string dump(const Instance& it) {
  std::string s = "{\"t\":" + n(it.t) + ",\"blink\":" + n(it.blink) + ",\"seed\":" + std::to_string(it.seed);
  s += ",\"inp\":" + all(it.inp, n) + ",\"raw\":" + all(it.raw, n) + ",\"P\":" + all(it.P, n) + ",\"order\":" + all(it.order, [](int i) { return std::to_string(i); });
  s += ",\"states\":" + all(it.layers, [](const LayerState& l) { return std::to_string(l.s); });
  s += ",\"parts\":" + all(it.parts, [](const PartState& p) {
    return "{\"m\":" + all(p.m, n) + ",\"o\":" + n(p.o) + ",\"a\":" + n(p.a) + ",\"R\":" + n(p.turned) + ",\"f\":" + fill(p.f) + ",\"l\":" + fill(p.l) + ",\"d\":" + all(p.outline, [](const Outline& o) { return "[" + std::string(o.closed ? "1" : "0") + (o.xy.empty() ? "" : ",") + all(o.xy, n).substr(1); }) + ",\"k\":" + (p.dashed ? "[" + all(p.dash, n) + "," + n(p.phase) + "]" : "null") + ",\"box\":" + (p.boxed ? all(p.box, n) : "null") + "}";
  });
  return s + "}";
}

static int play(const char* path) {
  const auto bytes = bytesOf(path);
  const Loaded got = load(bytes.data(), bytes.size());
  if (!got.doc) { std::cout << "{\"error\":\"" << got.code << "\"}\n"; return 0; }
  Player p(got.doc);
  Instance& it = p.instance();
  test::Svg svg;
  std::string line;
  while (std::getline(std::cin, line)) {
    std::istringstream in(line);
    std::string op, a, b;
    double x = 0, y = 0, w = 0, h = 0;
    in >> op;
    // straight to the engine, as runtime.js is asked
    if (op == "start") { in >> a; it.start(a); it.tick(0); }
    else if (op == "tick") { in >> x; it.tick(x); }
    else if (op == "set") { in >> a >> x; std::cout << (it.set(a, x) ? "true\n" : "false\n"); }
    else if (op == "say") { in >> a >> b; std::cout << (it.set(a, b) ? "true\n" : "false\n"); }
    else if (op == "point") { in >> a >> x >> y; std::cout << (it.point(a, x, y) ? "true\n" : "false\n"); }
    else if (op == "go") { in >> a; std::cout << (it.go(a) ? "true\n" : "false\n"); }
    else if (op == "look") { in >> x >> y >> w >> h; it.lookAt(x, y, w, h); }
    else if (op == "drag") { int i = 0; in >> i >> x >> y; it.drag(i, x, y); }
    else if (op == "drop") it.drop();
    else if (op == "color") { in >> a >> b; Color c; std::cout << (readColor(b, c) && it.recolor(a, c) ? "true\n" : "false\n"); }
    else if (op == "settle") it.settle();
    else if (op == "hit") { in >> x >> y; std::cout << "[" << it.hit(x, y, Instance::Wants::tap) << "," << it.hit(x, y, Instance::Wants::grab) << "," << it.hit(x, y, Instance::Wants::any) << "]\n"; }
    else if (op == "dump") std::cout << dump(it) << "\n";
    else if (op == "svg") { const Doc& d = *got.doc; p.scene().build(it, d.hasBg ? &d.bg : nullptr); svg.take(p.scene()); std::cout << svg.draw(p.scene(), d.w, d.h) << "\n"; }
    else if (op == "events") { std::cout << all(it.events, [&](const Event& e) { const Layer& l = got.doc->layers[static_cast<size_t>(e.layer)]; const State& s = l.states[static_cast<size_t>(e.state_)]; return e.kind == Event::state ? "[\"state\",\"" + l.name + "\",\"" + s.name + "\"]" : "[\"emit\",\"" + s.emit + "\"]"; }) << "\n"; it.events.clear(); }
    // … and through the door the views use
    else if (op == "setup" || op == "call") { std::string rest; std::getline(in, rest); for (char& c : rest) { if (c == '|') c = '\x1f'; if (c == ';') c = '\x1e'; } rest.erase(0, 1); const auto asks = readAsks(rest); if (op == "setup") p.setup(asks); else for (const auto& q : asks) std::cout << (p.call(q) ? "true\n" : "false\n"); }
    else if (op == "frame") { in >> x; std::cout << (p.frame(x) ? "true\n" : "false\n"); }
    else if (op == "still") { in >> x; p.setStill(x != 0); }
    else if (op == "size") { in >> x >> y; p.resize(x, y); std::cout << all(p.view(), n) << "\n"; }
    else if (op == "reach") std::cout << all(p.reach(), n) << "\n";
    else if (op == "down") { in >> x >> y; std::cout << (p.down(x, y) ? "true\n" : "false\n"); }
    else if (op == "move") { in >> x >> y; p.move(x, y); }
    else if (op == "up") p.up();
    else if (op == "running") std::cout << (p.running() ? "true\n" : "false\n");
    else if (op == "about") { std::string s = p.about(); for (char& c : s) { if (c == '\x1f') c = '|'; if (c == '\x1e') c = ';'; } std::cout << "\"" << s << "\"\n"; }
    else if (op == "state") std::cout << "\"" << p.state() << "\"\n";
    else if (op == "told") { std::string s; p.drain([&](const char* t, const std::string& name, const std::string& more) { s += (s.empty() ? "" : ",") + std::string("\"") + t + ":" + name + (more.empty() ? "" : ":" + more) + "\""; }); std::replace(s.begin(), s.end(), '\x1f', '|'); std::cout << "[" << s << "]\n"; }
    else { std::cerr << "no such thing: " << op << "\n"; return 1; }
  }
  return 0;
}

static double nowUs() { return std::chrono::duration<double, std::micro>(std::chrono::steady_clock::now().time_since_epoch()).count(); }
static int bench(int count, char** files) {
  std::cout << "[";
  for (int f = 0; f < count; f++) {
    const auto bytes = bytesOf(files[f]);
    double t = nowUs();
    Loaded got;
    for (int k = 0; k < 50; k++) got = load(bytes.data(), bytes.size());
    const double loading = (nowUs() - t) / 50;
    if (!got.doc) return 1;
    Player p(got.doc);
    Instance& it = p.instance();
    const auto& states = got.doc->layers.empty() ? std::vector<State>{} : got.doc->layers[0].states;
    std::vector<double> ticks, builds;
    size_t news = 0, frames = 0;
    // every state in turn at 120 a second, long enough for all of them to be warm the second time round
    for (int round = 0; round < 2; round++) for (size_t s = 0; s < std::max<size_t>(1, states.size()); s++) {
      if (!states.empty()) it.go(states[s].name);
      for (int k = 0; k < 240; k++) {
        const size_t before = taken;
        const double a = nowUs();
        it.tick(1000.0 / 120);
        const double b = nowUs();
        p.scene().build(it, nullptr); p.scene().taken();
        const double c = nowUs();
        it.events.clear();
        if (round) { ticks.push_back(b - a); builds.push_back(c - b); news += taken - before; frames++; }
      }
    }
    const auto at = [](std::vector<double>& v, double q) { std::sort(v.begin(), v.end()); return v[static_cast<size_t>(q * static_cast<double>(v.size() - 1))]; };
    std::cout << (f ? "," : "") << "{\"name\":\"" << got.doc->name << "\",\"bytes\":" << bytes.size() << ",\"parts\":" << got.doc->parts.size() << ",\"loadUs\":" << loading << ",\"tickP50\":" << at(ticks, 0.5) << ",\"tickP99\":" << at(ticks, 0.99) << ",\"sceneP50\":" << at(builds, 0.5) << ",\"sceneP99\":" << at(builds, 0.99) << ",\"allocsPerFrame\":" << static_cast<double>(news) / static_cast<double>(frames) << "}";
  }
  std::cout << "]\n";
  return 0;
}

/// Whatever is in a file, reading it ends in a character or an error, and a character can be played
static int chew(const char* path) {
  const auto good = bytesOf(path);
  // broken under the wrapping, or the checksum would catch every one of them
  std::vector<uint8_t> body(static_cast<size_t>(good[12]) | static_cast<size_t>(good[13]) << 8 | static_cast<size_t>(good[14]) << 16);
  uLongf size = static_cast<uLongf>(body.size());
  uncompress(body.data(), &size, good.data() + 20, static_cast<uLong>(good.size() - 20));
  uint32_t seed = 7;
  const auto rand = [&] { seed = seed * 1664525 + 1013904223; return seed >> 8; };
  int played = 0;
  for (int k = 0; k < 6000; k++) {
    auto b = body;
    for (uint32_t i = 0, many = 1 + rand() % 4; i < many; i++) { const size_t at = rand() % b.size(); if (rand() % 8 == 0) b.resize(at + 1); else b[at] = static_cast<uint8_t>(rand() % 3 ? rand() : b[at] ^ (1u << (rand() % 8))); }
    std::vector<uint8_t> file(good.begin(), good.begin() + 20);
    file[5] = 0;
    const uint32_t n = static_cast<uint32_t>(b.size()), crc = static_cast<uint32_t>(crc32(0, b.data(), n));
    for (int i = 0; i < 4; i++) { file[12 + static_cast<size_t>(i)] = static_cast<uint8_t>(n >> (8 * i)); file[16 + static_cast<size_t>(i)] = static_cast<uint8_t>(crc >> (8 * i)); }
    file.insert(file.end(), b.begin(), b.end());
    const Loaded got = load(file.data(), file.size());
    if (!got.doc) continue;
    played++;
    Player p(got.doc);
    p.setup({});
    for (const auto& s : got.doc->layers) if (!s.states.empty()) p.call({"go", "", s.states.back().name, -1, 0});
    for (int i = 0; i < 12; i++) p.frame(i * 16.7);
    p.down(p.instance().doc().w / 2, p.instance().doc().h / 2); p.move(3, 3); p.frame(300); p.up();
  }
  std::cout << played << "\n";
  return 0;
}

int main(int argc, char** argv) {
  const std::string what = argc > 2 ? argv[1] : "";
  if (what == "play") return play(argv[2]);
  if (what == "bench") return bench(argc - 2, argv + 2);
  if (what == "chew") return chew(argv[2]);
  std::cerr << "tool play|bench|chew file.blooby\n";
  return 2;
}
