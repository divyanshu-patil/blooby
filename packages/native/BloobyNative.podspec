require "json"

package = JSON.parse(File.read(File.join(__dir__, "package.json")))

Pod::Spec.new do |s|
  s.name         = "BloobyNative"
  s.version      = package["version"]
  s.summary      = package["description"]
  s.homepage     = package["homepage"]
  s.license      = package["license"]
  s.authors      = package["author"]
  s.platforms    = { :ios => min_ios_version_supported }
  s.source       = { :git => "https://github.com/divyanshu-patil/blooby.git", :tag => "native-v#{s.version}" }

  s.source_files = "cpp/*.{hpp,cpp}", "ios/shared/**/*.{h,mm}", "ios/react/*.{h,mm}"
  s.private_header_files = "cpp/*.hpp", "ios/**/*.h"
  s.frameworks   = "UIKit", "QuartzCore", "Metal", "CoreGraphics"
  s.libraries    = "z"
  # the engine adds and multiplies as JavaScript does: no fused steps, or its numbers would not be the web's
  s.compiler_flags = "-ffp-contract=off"

  install_modules_dependencies(s)
end
