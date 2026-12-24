package com.bloobynative

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.WritableMap
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.uimanager.ViewManager
import com.facebook.react.uimanager.ViewManagerDelegate
import com.facebook.react.uimanager.annotations.ReactProp
import com.facebook.react.uimanager.events.Event
import com.facebook.react.viewmanagers.BloobyViewManagerDelegate
import com.facebook.react.viewmanagers.BloobyViewManagerInterface

class BloobyPackage : ReactPackage {
  @Deprecated("React Native asks for it still")
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> = emptyList()
  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> = listOf(BloobyViewManager())
}

/** React Native's component round a BloobyCanvas, and nothing more */
internal class BloobyViewManager : SimpleViewManager<BloobyCanvas>(), BloobyViewManagerInterface<BloobyCanvas> {
  private val delegate = BloobyViewManagerDelegate(this)
  override fun getDelegate(): ViewManagerDelegate<BloobyCanvas> = delegate
  override fun getName() = "BloobyView"
  override fun createViewInstance(context: ThemedReactContext) = BloobyCanvas(context)

  // both wait until all of its props are here (below)
  private val sources = java.util.WeakHashMap<BloobyCanvas, Array<String>>()
  private fun of(view: BloobyCanvas) = sources.getOrPut(view) { arrayOf("", "") }
  @ReactProp(name = "source") override fun setSource(view: BloobyCanvas, value: String?) { of(view)[0] = value ?: "" }
  @ReactProp(name = "setup") override fun setSetup(view: BloobyCanvas, value: String?) { of(view)[1] = value ?: "" }

  override fun onAfterUpdateTransaction(view: BloobyCanvas) {
    super.onAfterUpdateTransaction(view)
    if (view.onTold == null) view.onTold = { type, name, detail ->
      UIManagerHelper.getEventDispatcher(view.context as ThemedReactContext)?.dispatchEvent(Told(UIManagerHelper.getSurfaceId(view), view.id, type, name, detail))
    }
    view.setup = of(view)[1]
    view.source = of(view)[0]
  }
  override fun onDropViewInstance(view: BloobyCanvas) { sources.remove(view); view.clear(); super.onDropViewInstance(view) }

  override fun call(view: BloobyCanvas, op: String, name: String, text: String, x: Double, y: Double) { view.call(op, name, text, x, y) }
}

private class Told(surface: Int, view: Int, private val type: String, private val name: String, private val detail: String) : Event<Told>(surface, view) {
  override fun getEventName() = "topTold"
  // each of them is news: two in one frame are not one
  override fun canCoalesce() = false
  override fun getEventData(): WritableMap = Arguments.createMap().apply { putString("type", type); putString("name", name); putString("detail", detail) }
}
