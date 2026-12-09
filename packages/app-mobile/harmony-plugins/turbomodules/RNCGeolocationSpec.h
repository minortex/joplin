/*
 * C++ half of the `RNCGeolocation` TurboModule (see RNCClipboardSpec.h for why
 * the ArkTS class needs a paired C++ `methodMap_`).
 *
 * Mirrors what `react-native codegen-lib-harmony` would generate for the
 * `@react-native-community/geolocation` spec (js/NativeRNCGeolocation.ts).
 */
#pragma once

#include <ReactCommon/TurboModule.h>
#include "RNOH/ArkTSTurboModule.h"

namespace rnoh {

class JSI_EXPORT NativeRNCGeolocationSpecJSI : public ArkTSTurboModule {
 public:
  NativeRNCGeolocationSpecJSI(
      const ArkTSTurboModule::Context ctx,
      const std::string name);
};

} // namespace rnoh
