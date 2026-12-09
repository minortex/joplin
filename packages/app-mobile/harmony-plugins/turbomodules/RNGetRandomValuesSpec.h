/*
 * C++ half of the `RNGetRandomValues` TurboModule (see RNCClipboardSpec.h for
 * why the ArkTS class needs a paired C++ `methodMap_`).
 */
#pragma once

#include <ReactCommon/TurboModule.h>
#include "RNOH/ArkTSTurboModule.h"

namespace rnoh {

class JSI_EXPORT NativeRNGetRandomValuesSpecJSI : public ArkTSTurboModule {
 public:
  NativeRNGetRandomValuesSpecJSI(
      const ArkTSTurboModule::Context ctx,
      const std::string name);
};

} // namespace rnoh
