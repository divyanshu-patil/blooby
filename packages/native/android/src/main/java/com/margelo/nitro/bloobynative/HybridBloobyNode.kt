package com.margelo.nitro.bloobynative

import androidx.annotation.Keep
import com.bloobynative.BloobyCanvas
import com.facebook.proguard.annotations.DoNotStrip
import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.callAndForget
import com.margelo.nitro.renderer.AndroidHost
import com.margelo.nitro.renderer.NativeView
import com.margelo.nitro.renderer.ViewOperations
import com.margelo.nitro.renderer.ViewState

/** NitroUI's view round a BloobyCanvas, and nothing more */
@Keep
@DoNotStrip
class HybridBloobyNode private constructor(private val canvas: BloobyCanvas, override val nativeState: ViewState) : HybridBloobyNodeSpec(), NativeView, ViewOperations by nativeState {
  init { nativeState.bind(this) }

  override var source = ""
  override var setup = ""
  override var label: String? = null
  override var onTold: Callback<(type: String, name: String, detail: String) -> Unit>? = null

  /** Once all of its props are here: one that is loaded already says so at once */
  override fun afterUpdate() {
    nativeState.afterUpdate()
    if (canvas.onTold == null) canvas.onTold = { type, name, detail ->
      if (type == "load" && label == null) canvas.contentDescription = name
      onTold?.callAndForget(type, name, detail)
    }
    label?.let { canvas.contentDescription = it }
    canvas.setup = setup
    canvas.source = source
  }

  override fun call(op: String, name: String, text: String, x: Double, y: Double) { canvas.call(op, name, text, x, y) }

  override fun dispose() { canvas.dispose(); super.dispose() }

  companion object : HybridBloobyNodeSpec.Companion {
    override fun constructor(): HybridBloobyNode { val canvas = BloobyCanvas(AndroidHost.context); return HybridBloobyNode(canvas, ViewState(canvas)) }
  }
}
