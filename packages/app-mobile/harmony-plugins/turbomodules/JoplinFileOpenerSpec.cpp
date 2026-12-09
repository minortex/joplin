/*
 * C++ half of the `JoplinFileOpener` TurboModule (see
 * JoplinFileOpenerSpec.h). `openFile` is Promise-returning; the arity matches
 * the ArkTS method in JoplinFileOpenerTurboModule.ets.
 */
#include "JoplinFileOpenerSpec.h"

using namespace rnoh;
using namespace facebook;

NativeJoplinFileOpenerSpecJSI::NativeJoplinFileOpenerSpecJSI(
    const ArkTSTurboModule::Context ctx,
    const std::string name)
    : ArkTSTurboModule(ctx, name) {
  methodMap_ = {
      ARK_ASYNC_METHOD_METADATA(openFile, 2),
  };
}
