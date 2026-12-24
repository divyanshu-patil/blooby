package com.bloobynative

import android.view.Choreographer

/** One clock for all of them: they move together, and are drawn in one go. It stands still when none of them moves. */
internal object BloobyClock : Choreographer.FrameCallback {
  private val all = LinkedHashSet<BloobyCanvas>()
  private var ticking = false

  fun add(canvas: BloobyCanvas) {
    all.add(canvas)
    if (!ticking) { ticking = true; Choreographer.getInstance().postFrameCallback(this) }
  }
  fun remove(canvas: BloobyCanvas) { all.remove(canvas) }

  override fun doFrame(nanos: Long) {
    // whoever is told something may take a view away, or put one in
    for (canvas in all.toTypedArray()) if (canvas in all && !canvas.frame(nanos / 1e6)) all.remove(canvas)
    BloobyEngine.flush()
    ticking = all.isNotEmpty()
    if (ticking) Choreographer.getInstance().postFrameCallback(this)
  }
}
