/*
 * C++ half of the `JoplinPermissions` TurboModule (see
 * JoplinPermissionsSpec.h). Every method is Promise-returning; the arities
 * match the ArkTS methods in JoplinPermissionsTurboModule.ets.
 */
#include "JoplinPermissionsSpec.h"

using namespace rnoh;
using namespace facebook;

NativeJoplinPermissionsSpecJSI::NativeJoplinPermissionsSpecJSI(
    const ArkTSTurboModule::Context ctx,
    const std::string name)
    : ArkTSTurboModule(ctx, name) {
  methodMap_ = {
      ARK_ASYNC_METHOD_METADATA(check, 1),
      ARK_ASYNC_METHOD_METADATA(request, 1),
      ARK_ASYNC_METHOD_METADATA(requestMultiple, 1),
  };
}
