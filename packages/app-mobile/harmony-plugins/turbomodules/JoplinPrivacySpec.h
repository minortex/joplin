/*
 * C++ half of the `JoplinPrivacy` TurboModule (see
 * JoplinPrivacyTurboModule.ets).
 */
#pragma once

#include <ReactCommon/TurboModule.h>
#include "RNOH/ArkTSTurboModule.h"

namespace rnoh {

class JSI_EXPORT NativeJoplinPrivacySpecJSI : public ArkTSTurboModule {
 public:
  NativeJoplinPrivacySpecJSI(
      const ArkTSTurboModule::Context ctx,
      const std::string name);
};

} // namespace rnoh
