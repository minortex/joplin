/*
 * C++ half of the `JoplinPermissions` TurboModule (see
 * JoplinPermissionsTurboModule.ets).
 *
 * Injected into the generated (CNG) HarmonyOS project by
 * harmony-plugins/withJoplinHarmonyTurboModules.js. See RNCClipboardSpec.h for
 * why the C++ `methodMap_` half is required.
 */
#pragma once

#include <ReactCommon/TurboModule.h>
#include "RNOH/ArkTSTurboModule.h"

namespace rnoh {

class JSI_EXPORT NativeJoplinPermissionsSpecJSI : public ArkTSTurboModule {
 public:
  NativeJoplinPermissionsSpecJSI(
      const ArkTSTurboModule::Context ctx,
      const std::string name);
};

} // namespace rnoh
