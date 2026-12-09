/*
 * C++ package that registers the C++ half of Joplin's HarmonyOS
 * TurboModules (see RNCClipboardSpec.h).
 */
#include "JoplinHarmonyCppPackage.h"

#include "RNCClipboardSpec.h"
#include "RNCNetInfoSpec.h"
#include "RNCGeolocationSpec.h"
#include "RNGetRandomValuesSpec.h"
#include "JoplinDocumentPickerSpec.h"
#include "JoplinCryptoSpec.h"
#include "JoplinRsaSpec.h"
#include "JoplinWebDavSpec.h"
#include "JoplinPermissionsSpec.h"

using namespace rnoh;
using namespace facebook;

namespace {

class JoplinHarmonyTurboModuleFactoryDelegate
    : public TurboModuleFactoryDelegate {
 public:
  SharedTurboModule createTurboModule(Context ctx, const std::string& name)
      const override {
    if (name == "RNCClipboard") {
      return std::make_shared<NativeRNCClipboardSpecJSI>(ctx, name);
    } else if (name == "RNCNetInfo") {
      return std::make_shared<NativeRNCNetInfoSpecJSI>(ctx, name);
    } else if (name == "RNCGeolocation") {
      return std::make_shared<NativeRNCGeolocationSpecJSI>(ctx, name);
    } else if (name == "RNGetRandomValues") {
      return std::make_shared<NativeRNGetRandomValuesSpecJSI>(ctx, name);
    } else if (name == "JoplinDocumentPicker") {
      return std::make_shared<NativeJoplinDocumentPickerSpecJSI>(ctx, name);
    } else if (name == "JoplinCrypto") {
      return std::make_shared<NativeJoplinCryptoSpecJSI>(ctx, name);
    } else if (name == "JoplinRsa") {
      return std::make_shared<NativeJoplinRsaSpecJSI>(ctx, name);
    } else if (name == "JoplinWebDav") {
      return std::make_shared<NativeJoplinWebDavSpecJSI>(ctx, name);
    } else if (name == "JoplinPermissions") {
      return std::make_shared<NativeJoplinPermissionsSpecJSI>(ctx, name);
    }
    return nullptr;
  }
};

} // namespace

std::unique_ptr<TurboModuleFactoryDelegate>
JoplinHarmonyCppPackage::createTurboModuleFactoryDelegate() {
  return std::make_unique<JoplinHarmonyTurboModuleFactoryDelegate>();
}
