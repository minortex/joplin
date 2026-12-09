/*
 * C++ half of the `JoplinFileOpener` TurboModule (see
 * JoplinFileOpenerSpec.h).
 */
#pragma once

#include <ReactCommon/TurboModule.h>
#include "RNOH/ArkTSTurboModule.h"

namespace rnoh {

class JSI_EXPORT NativeJoplinFileOpenerSpecJSI : public ArkTSTurboModule {
 public:
  NativeJoplinFileOpenerSpecJSI(
      const ArkTSTurboModule::Context ctx,
      const std::string name);
};

} // namespace rnoh
