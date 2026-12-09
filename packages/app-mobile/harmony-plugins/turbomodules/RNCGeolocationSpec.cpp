/*
 * C++ half of the `RNCGeolocation` TurboModule (see RNCGeolocationSpec.h).
 */
#include "RNCGeolocationSpec.h"

using namespace rnoh;
using namespace facebook;

NativeRNCGeolocationSpecJSI::NativeRNCGeolocationSpecJSI(
    const ArkTSTurboModule::Context ctx,
    const std::string name)
    : ArkTSTurboModule(ctx, name) {
  methodMap_ = {
      ARK_METHOD_METADATA(setConfiguration, 1),
      ARK_METHOD_METADATA(requestAuthorization, 2),
      ARK_METHOD_METADATA(getCurrentPosition, 3),
      ARK_METHOD_METADATA(startObserving, 1),
      ARK_METHOD_METADATA(stopObserving, 0),
      ARK_METHOD_METADATA(addListener, 1),
      ARK_METHOD_METADATA(removeListeners, 1),
  };
}
