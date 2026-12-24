#pragma once
// The same file draws on a Mac, for the test that holds it to CoreGraphics
#ifdef __APPLE__
#define GL_SILENCE_DEPRECATION
#include <OpenGL/gl3.h>
#else
#include <GLES3/gl3.h>
#endif

#include "../../../../cpp/mesh.hpp"

/// A `Mesh` in OpenGL ES 3.0, with nothing a phone may not have. Metal keeps what a pixel is covered by in the tile it is drawing;
/// here that is a picture of its own, in which every outline has a place, drawn first and all at once:
///
///   1. how much of each pixel every outline covers, side by side: two draw calls
///   2. what is in a layer, if there are any, side by side too
///   3. the picture: a box for each thing in it, which looks up its cover and that of the clips it is under
///
/// One of these for all the characters of an app, on one thread, with its context current.
class BloobyGL {
 public:
  /// `room` is how high the picture of the covers gets before they are drawn in more turns than one
  explicit BloobyGL(int room = 2048) : most_(room) {}
  /// False when this GPU cannot do it
  bool open();
  /// `target` is a framebuffer; `down` when its first row is the bottom one, as a window's is
  void draw(const blooby::Mesh& mesh, GLuint target, int width, int height, bool down);
  /// The pictures it keeps, which are as big as the busiest character needed. They come back by themselves
  void rest();

 private:
  struct Shelves {
    struct Row { int y, height, x; };
    int width = 0, height = 0, used = 0;
    std::vector<Row> rows;
    void clear(int w, int h) { width = w; height = h; used = 0; rows.clear(); }
    bool put(int w, int h, int& x, int& y);
  };
  struct Picture { GLuint texture = 0, frame = 0; int width = 0, height = 0; };
  struct Program { GLuint id = 0; GLint size = -1, down = -1, stops = -1, origin = -1; };
  /// A Draw as the shaders read it: ten rows of four numbers
  struct Row {
    float m[4], at[2], half, rule, box[4], color[4], unit[4], unitAt[2], gradient, blend, axis[4], stop, stops, clip, end;
    float cover[2], target[2], source[2], none[2];   ///< from the view's pixels to where it is in the covers, in what it is drawn into, and in the layer it lays down
  };
  struct Range { uint32_t first = 0, count = 0; bool line = false; };

  Program edge_, line_, cover_, blend_;
  GLuint array_ = 0, pieces_ = 0, quads_ = 0, data_[3] = {};   // the numbers of the last frames are still being read while the next are written
  unsigned now_ = 0;
  Picture covers_, layers_[blooby::Mesh::layers], behind_;
  int most_, biggest_ = 0;

  Shelves room_, layerRoom_[blooby::Mesh::layers];
  std::vector<Row> rows_; std::vector<Range> ranges_; std::vector<uint32_t> placed_;
  std::vector<blooby::Piece> edges_, lines_;
  std::vector<uint32_t> into_[blooby::Mesh::layers + 1];
  uint32_t turn_ = 0;

  bool place(const blooby::Mesh& mesh, uint32_t draw);
  void flush(const blooby::Mesh& mesh, GLuint target, int width, int height, bool down);
  void paint(const blooby::Mesh& mesh, const std::vector<uint32_t>& list, GLuint layer, int width, int height, bool down);
  bool fit(Picture& p, GLenum kind, int width, int height);
  Program program(const char* vertex, const char* fragment, const char* more);
};
