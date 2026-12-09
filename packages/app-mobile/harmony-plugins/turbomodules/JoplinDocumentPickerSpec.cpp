/*
 * C++ half of the `JoplinDocumentPicker` TurboModule (see
 * JoplinDocumentPickerSpec.h). `pick` is a Promise-returning method that takes
 * a single `multiple` boolean argument.
 */
#include "JoplinDocumentPickerSpec.h"

using namespace rnoh;
using namespace facebook;

NativeJoplinDocumentPickerSpecJSI::NativeJoplinDocumentPickerSpecJSI(
    const ArkTSTurboModule::Context ctx,
    const std::string name)
    : ArkTSTurboModule(ctx, name) {
  methodMap_ = {
      ARK_ASYNC_METHOD_METADATA(pick, 1),
  };
}
