package com.bloobynative

import android.view.Surface

/** The engine all platforms share (cpp/), as Kotlin sees it. All but [find], [read] and [drop] on the main thread. */
internal object BloobyEngine {
  init {
    // a library of its own in React Native; in NitroUI it is part of the runtime, which is there already
    try { System.loadLibrary("blooby") } catch (_: UnsatisfiedLinkError) {}
  }

  external fun create(): Long
  external fun destroy(canvas: Long)

  external fun find(uri: ByteArray): Long
  external fun read(uri: ByteArray, file: ByteArray, why: Array<ByteArray?>): Long
  external fun drop(doc: Long)
  external fun show(canvas: Long, doc: Long, width: Double, height: Double, still: Boolean, setup: ByteArray): ByteArray?
  external fun able(): Boolean

  external fun setup(canvas: Long, lines: ByteArray)
  external fun call(canvas: Long, line: ByteArray): Boolean
  external fun resize(canvas: Long, width: Double, height: Double)
  external fun still(canvas: Long, on: Boolean)
  external fun rest(canvas: Long)
  external fun redraw(canvas: Long)

  external fun down(canvas: Long, x: Double, y: Double): Boolean
  external fun move(canvas: Long, x: Double, y: Double)
  external fun up(canvas: Long)

  external fun frame(canvas: Long, ms: Double): Int
  external fun reach(canvas: Long, to: DoubleArray)
  external fun surface(canvas: Long, surface: Surface?, x: Double, y: Double, density: Double, width: Int, height: Int)
  external fun draw(canvas: Long)
  external fun flush()
  external fun told(canvas: Long): ByteArray?
}
