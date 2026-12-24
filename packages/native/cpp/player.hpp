#pragma once
#include <functional>
#include <memory>
#include <string>
#include <vector>

#include "scene.hpp"

/// A character on a screen: player.js without the page. Everything React Native and NitroUI, iOS and Android have in common is
/// here, so a view has only this to do: give it its size, the time and the finger, draw `scene()` when `frame` says so, and pass on
/// what `drain` tells. One thread (the one that draws) for all of it.
///
/// `call(op, name, text, x, y)` is the one door for everything an app can ask, and `setup` is the same asks as lines, for props:
///
///   play · pause · stop                          stop goes back to how it began and stays there
///   play      text=state x=ms y=ms               only from there to there, from its start; y=-1 is its end
///   seek      text=state x=ms                    exactly that moment, always the same picture
///   progress  text=state x=0..1                  the same, as a part of how long the state is
///   go        text=state x=ms or -1              mixes over to it: as it was made, or in that many ms
///   number    name x · text name text · point name x y       inputs: numbers, booleans and triggers (1), choices, pairs
///   color     name text=#rrggbb                  another colour for a name in its palette
///   pointer   name=follow|touch|sensitivity|amount|smooth|near x
///   playing x · fps x=most, 0 for all there are
///   speed x                                      1 as made, less than nothing goes backwards
///   loop x=-1 as made, 0 on and on, or how many times
///   mode text=forward|reverse|bounce|reverse-bounce · segment text=state or any x=ms y=ms, 0 0 for all of it
///   mix x=ms                                     how long it takes to go over to another state, -1 as made
///   tell name=progress x                         whether it says where it is on every frame
///   overflow text=visible|hidden                 whether what goes past its box is seen
///   fit text=contain|cover|fill · background text=#rrggbb, none or nothing for its own · motion text=system|always|never
///   state     text                               as a line: where it begins, and mixes over to when it changes
namespace blooby {

struct Ask { std::string op, name, text; double x = 0, y = 0; bool operator==(const Ask&) const = default; };
/// Lines as src/api.ts writes them: \x1f between the five, \x1e between the lines
std::vector<Ask> readAsks(const std::string& text);

class Player {
 public:
  explicit Player(std::shared_ptr<const Doc> doc);

  /// The declared side: only what is new since the last time is done, and what is no longer said is as it was made again
  void setup(const std::vector<Ask>& asks);
  /// False when there is no such state, input, colour or op
  bool call(const Ask& a);

  void resize(double w, double h);
  void setStill(bool systemWantsLessMotion);
  /// Moves on to this moment of a clock that never goes back, in ms. True when there is something new to draw
  bool frame(double ms);
  /// Whether it needs any more frames until something is asked of it
  bool running() const { return playing_ && !still(); }
  /// Off screen, or in the background: the next frame carries on from here and does not make up for the time between
  void rest() { last_ = -1; }
  double fps() const { return fps_; }
  /// Something is still to be drawn, whether or not it moves
  bool refreshing() const { return dirty_; }
  const Doc& doc() const { return *d_; }

  Scene& scene() { return scene_; }
  /// Lays out what has changed outside `frame`. True when there is something new to draw
  bool refresh();
  /// What was drawn last is not there any more: it is new again, changed or not
  void redraw() { dirty_ = force_ = true; }
  /// The character's own coordinates to the view's
  Mat view() const;
  /// x y w h of what there is to see, in the view's coordinates: all of the view, and more when it reaches out of it
  std::array<double, 4> reach() const;

  /// A finger, in the view's coordinates. `down` is true when it took hold of a part, which then is no longer a scroll
  bool down(double x, double y);
  void move(double x, double y);
  void up();

  /// type, name, detail: "state" its name and layer · "event" its name · "tap" the part · "loop" the state and how many times ·
  /// "complete" and "cancel" a state that came to its end, or was left before · "play" "pause" "stop" · "progress" the state, ms and 0 to 1
  using Told = std::function<void(const char* type, const std::string& name, const std::string& detail)>;
  void drain(const Told& told);
  /// For "load": name, w, h, then states with ms and whether they loop, inputs and colours, to be read by src/api.ts
  std::string about() const;

  Instance& instance() { return it_; }
  const std::string& state() const;

 private:
  std::shared_ptr<const Doc> d_;
  Instance it_; Scene scene_;
  std::vector<Ask> asks_; bool begun_ = false;
  std::string first_;
  double w_ = 0, h_ = 0, last_ = -1, speed_ = 1, fps_ = 0;
  int loop_ = -1, rounds_ = 0, in_ = 0;   ///< how often it is to go round, how often it has, and the state the first layer is in
  bool playing_ = true, dirty_ = true, force_ = true, over_ = false, system_ = false, ended_ = false, hides_ = false, back_ = false, again_ = false, progress_ = false;
  enum class Fit : uint8_t { contain, cover, fill } fit_ = Fit::contain;
  enum class Motion : uint8_t { system, always, never } motion_ = Motion::system;
  bool ownBg_ = true, hasBg_ = false; Color bg_;
  struct { bool on = false; double x = 0, y = 0; int part = -1; } held_;
  std::vector<std::array<std::string, 3>> told_;

  bool still() const { return motion_ == Motion::never || (motion_ == Motion::system && system_); }
  bool apply(const Ask& a, bool first);
  void unsay(const Ask& a);
  bool segment(const Ask& a);
  void way(double speed, bool back);
  void play(bool now, const char* told, bool first);
  bool ends(int state) const;
  void begin(const std::string& state);
  void seek(double ms, const std::string& state);
  double lengthOf(const std::string& state) const;
  void step(double dt);
  void poke();
  void turn();
  void over(bool now);
  std::array<double, 2> inside(double x, double y) const;
  void tell(const char* type, std::string name, std::string detail) { told_.push_back({type, std::move(name), std::move(detail)}); }
  void collect();
};

/// Characters by where they came from, so many views of one share it. It is forgotten when the last of them goes. Safe on any thread.
class Library {
 public:
  static std::shared_ptr<const Doc> find(const std::string& uri);
  static Loaded load(const std::string& uri, const uint8_t* bytes, size_t size);
};

}  // namespace blooby
