/*
 * C++ package that registers the C++ half of Joplin's HarmonyOS
 * TurboModules (see RNCClipboardSpec.h).
 *
 * Injected into the generated (CNG) HarmonyOS project by
 * harmony-plugins/withJoplinHarmonyTurboModules.js via withCppPackageProvider,
 * so the generated harmony/ directory stays disposable.
 */
#pragma once

#include "RNOH/Package.h"

namespace rnoh {

class JoplinHarmonyCppPackage : public Package {
 public:
  JoplinHarmonyCppPackage(Package::Context ctx) : Package(ctx) {}

  std::unique_ptr<TurboModuleFactoryDelegate> createTurboModuleFactoryDelegate()
      override;
};

} // namespace rnoh
