/*
 * C++ half of the `JoplinPrivacy` TurboModule (see JoplinPrivacySpec.h).
 * `getPrivacyStatementUrl` is Promise-returning; the arity matches the ArkTS
 * method in JoplinPrivacyTurboModule.ets.
 */
#include "JoplinPrivacySpec.h"

using namespace rnoh;
using namespace facebook;

NativeJoplinPrivacySpecJSI::NativeJoplinPrivacySpecJSI(
    const ArkTSTurboModule::Context ctx,
    const std::string name)
    : ArkTSTurboModule(ctx, name) {
  methodMap_ = {
      ARK_ASYNC_METHOD_METADATA(getPrivacyStatementUrl, 0),
  };
}
