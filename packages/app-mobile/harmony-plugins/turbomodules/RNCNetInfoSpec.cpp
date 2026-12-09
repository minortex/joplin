/*
 * C++ half of the `RNCNetInfo` TurboModule (see RNCNetInfoSpec.h).
 */
#include "RNCNetInfoSpec.h"

using namespace rnoh;
using namespace facebook;

NativeRNCNetInfoSpecJSI::NativeRNCNetInfoSpecJSI(
    const ArkTSTurboModule::Context ctx,
    const std::string name)
    : ArkTSTurboModule(ctx, name) {
  methodMap_ = {
      ARK_METHOD_METADATA(configure, 1),
      ARK_ASYNC_METHOD_METADATA(getCurrentState, 1),
      ARK_METHOD_METADATA(addListener, 1),
      ARK_METHOD_METADATA(removeListeners, 1),
  };
}
