internal import BloobyNativeCanvas
internal import NitroModules
internal import NitroUIRenderer
internal import UIKit

/// NitroUI's view round a BloobyCanvas, and nothing more
final class HybridBloobyNode: HybridBloobyNodeSpec {
  typealias AllowedChildrenType = Never

  private let canvas = BloobyCanvas(frame: .zero)
  let layoutNode = LayoutNode()
  var parentReference: (any HybridViewSpec)?
  var gestureRecognizers: [any HybridGestureRecognizerSpec] = []
  var view: UIView { canvas }

  var source = ""
  var setup = ""
  var label: String?
  var onTold: (any Callback<(String, String, String), Void>)?

  /// Once all of its props are here: one that is loaded already says so at once
  func afterUpdate() throws {
    if canvas.onTold == nil {
      canvas.isAccessibilityElement = true
      canvas.accessibilityTraits = .image
      canvas.onTold = { [weak self] type, name, detail in
        guard let self else { return }
        if type == "load" && self.label == nil { self.canvas.accessibilityLabel = name }
        self.onTold?.callAndForget(type, name, detail)
      }
    }
    if let label { canvas.accessibilityLabel = label }
    canvas.setup = setup
    canvas.source = source
  }

  func call(op: String, name: String, text: String, x: Double, y: Double) throws {
    canvas.call(op, name: name, text: text, x: x, y: y)
  }
}
