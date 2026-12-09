/*
 * C++ half of the `RNCNetInfo` TurboModule (see RNCClipboardSpec.h for why the
 * ArkTS class needs a paired C++ `methodMap_`).
 *
 * Mirrors what `react-native codegen-lib-harmony` would generate for the
 * `@react-native-community/netinfo` spec
 * (src/internal/NativeRNCNetInfo.ts).
 */
#pragma once

#include <ReactCommon/TurboModule.h>
#include "RNOH/ArkTSTurboModule.h"

namespace rnoh {

class JSI_EXPORT NativeRNCNetInfoSpecJSI : public ArkTSTurboModule {
 public:
  NativeRNCNetInfoSpecJSI(
      const ArkTSTurboModule::Context ctx,
      const std::string name);
};

} // namespace rnoh
