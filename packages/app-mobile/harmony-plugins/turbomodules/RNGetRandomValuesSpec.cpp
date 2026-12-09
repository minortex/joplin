/*
 * C++ half of the `RNGetRandomValues` TurboModule (see
 * RNGetRandomValuesSpec.h).
 */
#include "RNGetRandomValuesSpec.h"

using namespace rnoh;
using namespace facebook;

NativeRNGetRandomValuesSpecJSI::NativeRNGetRandomValuesSpecJSI(
    const ArkTSTurboModule::Context ctx,
    const std::string name)
    : ArkTSTurboModule(ctx, name) {
  methodMap_ = {
      // getRandomBase64 is a synchronous method returning a string.
      ARK_METHOD_METADATA(getRandomBase64, 1),
  };
}
