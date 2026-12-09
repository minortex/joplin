/*
 * C++ half of the `RNCClipboard` TurboModule (see RNCClipboardSpec.h).
 *
 * `methodMap_` is what makes each JS property resolve to a callable function.
 * Every entry forwards to the paired ArkTS class
 * (RNCClipboardTurboModule.ets) over the RNOH bridge:
 *   - ARK_ASYNC_METHOD_METADATA -> Promise-returning methods
 *   - ARK_METHOD_METADATA       -> synchronous (void) methods
 *
 * The arities match the `Spec` in
 * @react-native-clipboard/clipboard/src/NativeClipboardModule.ts.
 */
#include "RNCClipboardSpec.h"

using namespace rnoh;
using namespace facebook;

NativeRNCClipboardSpecJSI::NativeRNCClipboardSpecJSI(
    const ArkTSTurboModule::Context ctx,
    const std::string name)
    : ArkTSTurboModule(ctx, name) {
  methodMap_ = {
      ARK_ASYNC_METHOD_METADATA(getString, 0),
      ARK_ASYNC_METHOD_METADATA(getStrings, 0),
      ARK_ASYNC_METHOD_METADATA(getImagePNG, 0),
      ARK_ASYNC_METHOD_METADATA(getImageJPG, 0),
      ARK_ASYNC_METHOD_METADATA(setImage, 1),
      ARK_ASYNC_METHOD_METADATA(getImage, 0),
      ARK_ASYNC_METHOD_METADATA(hasString, 0),
      ARK_ASYNC_METHOD_METADATA(hasImage, 0),
      ARK_ASYNC_METHOD_METADATA(hasURL, 0),
      ARK_ASYNC_METHOD_METADATA(hasNumber, 0),
      ARK_ASYNC_METHOD_METADATA(hasWebURL, 0),
      ARK_METHOD_METADATA(setString, 1),
      ARK_METHOD_METADATA(setStrings, 1),
      ARK_METHOD_METADATA(setListener, 0),
      ARK_METHOD_METADATA(removeListener, 0),
      ARK_METHOD_METADATA(addListener, 1),
      ARK_METHOD_METADATA(removeListeners, 1),
  };
}
