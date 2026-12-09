/*
 * C++ half of the `JoplinWebDav` TurboModule (see JoplinWebDavSpec.h). `request`
 * is Promise-returning; the arity matches the ArkTS method in
 * JoplinWebDavTurboModule.ets.
 */
#include "JoplinWebDavSpec.h"

using namespace rnoh;
using namespace facebook;

NativeJoplinWebDavSpecJSI::NativeJoplinWebDavSpecJSI(
    const ArkTSTurboModule::Context ctx,
    const std::string name)
    : ArkTSTurboModule(ctx, name) {
  methodMap_ = {
      ARK_ASYNC_METHOD_METADATA(request, 1),
  };
}
