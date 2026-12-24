package com.bloobynative

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Rect
import android.graphics.SurfaceTexture
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.MotionEvent
import android.view.Surface
import android.view.TextureView
import android.view.View
import android.view.ViewGroup
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max

/** A character on the screen. React Native's component and NitroUI's view are each a few lines round one of these. Main thread only. */
class BloobyCanvas(context: Context) : ViewGroup(context) {
  /** type, name, detail: what `Player::drain` tells (cpp/player.hpp), and load and error */
  var onTold: ((type: String, name: String, detail: String) -> Unit)? = null

  /** Where its .blooby file is: file:, http(s):, content:, data: with it inside, or the name of one in res/raw */
  var source: String? = null
    set(value) { if (field != value) { field = value; load(value) } }

  /** What it is told to be, as lines (cpp/player.hpp says what can be in them). Only what is new in it is done */
  var setup: String = ""
    set(value) { if (field != value) { field = value; if (loaded) { BloobyEngine.setup(canvas, value.encodeToByteArray()); wake() } } }

  private var canvas = BloobyEngine.create()
  private var loaded = false
  private var asked = 0                   // which load is the last one
  private val density = resources.displayMetrics.density.toDouble()
  private var pane: Pane? = null          // where it is drawn, and …
  private var before: Pane? = null        // … was until that has something to show
  private var shown = false
  private val reach = DoubleArray(4)
  private val seen = Rect()

  init { clipChildren = false; clipToPadding = false; importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_YES }

  /** One thing asked of it now. False when it has no such state, input or colour, or is not loaded yet */
  fun call(op: String, name: String, text: String, x: Double, y: Double): Boolean {
    if (!loaded) return false
    val ok = BloobyEngine.call(canvas, listOf(op, name, text, x, y).joinToString("\u001f").encodeToByteArray())
    wake()
    return ok
  }

  /** Nothing in it, as when it was made: for hosts that use a view again */
  fun clear() {
    asked++
    onTold = null; source = null; setup = ""
    show(0)
    BloobyClock.remove(this)
    replace(null)
  }

  /** For good. A view that is only let go of is found by [finalize] */
  fun dispose() { clear(); if (canvas != 0L) { BloobyEngine.destroy(canvas); canvas = 0 } }
  protected fun finalize() { val c = canvas; canvas = 0; if (c != 0L) main.post { BloobyEngine.destroy(c) } }

  // ---- its file

  private fun load(source: String?) {
    val now = ++asked
    if (source.isNullOrEmpty()) return
    val uri = source.encodeToByteArray()
    // another view has it already: here now, without a frame in between
    BloobyEngine.find(uri).let { if (it != 0L) return show(it) }
    val from = context.applicationContext
    val read = {
      val why = arrayOfNulls<ByteArray>(2)
      val doc = try { BloobyEngine.read(uri, BloobyFiles.read(from, source), why) } catch (e: Exception) { why[0] = "not-found".encodeToByteArray(); why[1] = (e.message ?: "there is no such file").encodeToByteArray(); 0L }
      val then = Runnable {
        if (now != asked) { if (doc != 0L) BloobyEngine.drop(doc) }
        else if (doc != 0L) show(doc)
        else onTold?.invoke("error", String(why[0]!!), String(why[1]!!))
      }
      if (Looper.myLooper() == Looper.getMainLooper()) then.run() else main.post(then)   // not the view's own post: that waits until it is on the screen
    }
    // a few KB, so it is there before the first frame
    if (source.startsWith("data:")) read() else BloobyFiles.worker.execute { read() }
  }

  private fun show(doc: Long) {
    if (canvas == 0L) return
    val about = BloobyEngine.show(canvas, doc, width / density, height / density, still(), setup.encodeToByteArray())
    loaded = about != null
    if (about == null) return
    val (name, all) = String(about).split('\u001c', limit = 2)
    onTold?.invoke("load", name, all)
    // it reaches out of its box as far as it does, not as the last one did
    if (shown && (pane?.area ?: box()) != box()) replace(box())
    wake()
  }

  // ---- when it moves

  private fun still() = Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
  private fun wake() { if (loaded && shown) BloobyClock.add(this) }

  override fun onAttachedToWindow() { super.onAttachedToWindow(); look() }
  override fun onDetachedFromWindow() { super.onDetachedFromWindow(); look() }
  override fun onWindowVisibilityChanged(visibility: Int) { super.onWindowVisibilityChanged(visibility); look() }

  private fun look() {
    val now = isAttachedToWindow && windowVisibility == View.VISIBLE
    if (now == shown) return
    shown = now
    if (!loaded) return
    if (now) { BloobyEngine.still(canvas, still()); BloobyEngine.redraw(canvas); wake() } else { BloobyClock.remove(this); BloobyEngine.rest(canvas) }
  }

  /** One frame of the screen. False when it needs no more of them */
  internal fun frame(ms: Double): Boolean {
    if (!loaded || !shown) return false
    // not known before the thread that draws has asked for a GPU
    if (!BloobyEngine.able()) { loaded = false; onTold?.invoke("error", "unsupported", "This phone's GPU cannot draw it: it needs OpenGL ES 3.0 and pictures of half floats."); return false }
    if (width == 0 || height == 0) return true
    // out of sight it rests, and comes back where it was
    if (!isShown || !(pane ?: this).getGlobalVisibleRect(seen)) { BloobyEngine.rest(canvas); return true }
    val now = BloobyEngine.frame(canvas, ms)
    if (now and 1 != 0) draw()
    BloobyEngine.told(canvas)?.let { all -> for (one in String(all).split('\u001d')) { val (type, name, detail) = one.split('\u001c', limit = 3); onTold?.invoke(type, name, detail) } }
    return loaded && (now and 2 != 0 || pane?.ready != true)
  }

  // ---- where it is drawn

  private fun box() = Rect(0, 0, width, height)

  private fun draw() {
    BloobyEngine.reach(canvas, reach)
    val x0 = floor(reach[0] * density).toInt(); val y0 = floor(reach[1] * density).toInt()
    val x1 = ceil((reach[0] + reach[2]) * density).toInt(); val y1 = ceil((reach[1] + reach[3]) * density).toInt()
    val area = pane?.area
    if (area == null || !area.contains(x0, y0, x1, y1)) {
      // in steps of an eighth, so that a hop makes it bigger once or twice and not on every frame
      val sx = max(1, width / 8); val sy = max(1, height / 8)
      val now = Rect(Math.floorDiv(x0, sx) * sx, Math.floorDiv(y0, sy) * sy, width - Math.floorDiv(width - x1, sx) * sx, height - Math.floorDiv(height - y1, sy) * sy)
      if (area != null) now.union(area)
      if (now.width() > 4096 || now.height() > 4096) now.set(0, 0, width, height)
      if (now != area) replace(now)
    }
    BloobyEngine.draw(canvas)
  }

  /**
   * A pane never changes its size, or Android would show what was in it stretched for a frame. A bigger one takes its place, and the
   * one before stays until that has something to show.
   */
  private fun replace(area: Rect?) {
    before?.let(::removeView)
    before = pane
    pane = if (area == null || area.isEmpty) null else Pane(area).also { addView(it); it.place() }
    if (pane == null) { before?.let(::removeView); before = null; if (canvas != 0L) BloobyEngine.surface(canvas, null, 0.0, 0.0, 1.0, 0, 0) }
  }

  private inner class Pane(val area: Rect) : TextureView(this@BloobyCanvas.context), TextureView.SurfaceTextureListener {
    var ready = false
      private set

    init {
      isOpaque = false; surfaceTextureListener = this
      importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
      // as many frames as the screen has: where Android would else save some
      if (Build.VERSION.SDK_INT >= 35) requestedFrameRate = REQUESTED_FRAME_RATE_CATEGORY_HIGH
    }
    // its host may lay out nobody it does not know
    fun place() {
      measure(MeasureSpec.makeMeasureSpec(area.width(), MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(area.height(), MeasureSpec.EXACTLY))
      layout(area.left, area.top, area.right, area.bottom)
    }

    override fun onSurfaceTextureAvailable(texture: SurfaceTexture, width: Int, height: Int) {
      if (this !== pane || canvas == 0L) return
      val surface = Surface(texture)
      BloobyEngine.surface(canvas, surface, area.left / density, area.top / density, density, width, height)
      surface.release()
      ready = true
      BloobyEngine.redraw(canvas); wake()
    }
    override fun onSurfaceTextureSizeChanged(texture: SurfaceTexture, width: Int, height: Int) {}
    override fun onSurfaceTextureDestroyed(texture: SurfaceTexture): Boolean {
      ready = false
      if (this === pane && canvas != 0L) BloobyEngine.surface(canvas, null, 0.0, 0.0, 1.0, 0, 0)
      return true
    }
    override fun onSurfaceTextureUpdated(texture: SurfaceTexture) { val old = before ?: return; if (this === pane) { before = null; this@BloobyCanvas.post { removeView(old) } } }
  }

  override fun onMeasure(w: Int, h: Int) = setMeasuredDimension(getDefaultSize(suggestedMinimumWidth, w), getDefaultSize(suggestedMinimumHeight, h))
  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) { before?.place(); pane?.place() }
  override fun onSizeChanged(w: Int, h: Int, wasW: Int, wasH: Int) {
    super.onSizeChanged(w, h, wasW, wasH)
    if (loaded) BloobyEngine.resize(canvas, w / density, h / density)
    if (pane != null) replace(box())
    wake()
  }

  // ---- a finger

  @SuppressLint("ClickableViewAccessibility")
  override fun onTouchEvent(event: MotionEvent): Boolean {
    if (!loaded) return false
    val x = event.x / density; val y = event.y / density
    when (event.actionMasked) {
      // what it has hold of is dragged, and the list it is in stays where it is
      MotionEvent.ACTION_DOWN -> if (BloobyEngine.down(canvas, x, y)) parent?.requestDisallowInterceptTouchEvent(true)
      MotionEvent.ACTION_MOVE -> BloobyEngine.move(canvas, x, y)
      MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> BloobyEngine.up(canvas)
      else -> return true
    }
    wake()
    return true
  }

  override fun getAccessibilityClassName(): CharSequence = "android.widget.ImageView"

  private companion object { val main = Handler(Looper.getMainLooper()) }
}
