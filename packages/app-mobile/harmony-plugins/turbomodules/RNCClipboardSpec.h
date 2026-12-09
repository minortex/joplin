/*
 * C++ half of the `RNCClipboard` TurboModule.
 *
 * RNOH's ArkTS TurboModules are only half of the story: the ArkTS class
 * (RNCClipboardTurboModule.ets) implements the method bodies, but the method
 * *names* and arities that JavaScript can see come from a paired C++
 * `ArkTSTurboModule` subclass that fills in `methodMap_`. Without this half,
 * `TurboModuleFactory` finds the ArkTS instance but no C++ delegate provides
 * it, so JS `TurboModuleRegistry.getEnforcing('RNCClipboard')` throws
 * "Couldn't find Turbo Module on the ArkTs side ... CPP side?".
 *
 * This file mirrors what `react-native codegen-lib-harmony` would generate for
 * the `@react-native-clipboard/clipboard` spec (see
 * src/NativeClipboardModule.ts). It is injected into the generated (CNG)
 * HarmonyOS project by harmony-plugins/withJoplinHarmonyTurboModules.js.
 *
 * See docs/ohos_react_native/docs/Samples/using_turboModule and
 * docs/ohos_react_native/docs/zh-cn/02-开发/02-开发指南/TurboModule.md.
 */
#pragma once

#include <ReactCommon/TurboModule.h>
#include "RNOH/ArkTSTurboModule.h"

namespace rnoh {

class JSI_EXPORT NativeRNCClipboardSpecJSI : public ArkTSTurboModule {
 public:
  NativeRNCClipboardSpecJSI(
      const ArkTSTurboModule::Context ctx,
      const std::string name);
};

} // namespace rnoh
