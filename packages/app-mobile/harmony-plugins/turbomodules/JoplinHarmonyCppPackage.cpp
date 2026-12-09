/*
 * C++ package that registers the C++ half of Joplin's HarmonyOS
 * TurboModules (see RNGetRandomValuesSpec.h).
 */
#include "JoplinHarmonyCppPackage.h"

#include "RNGetRandomValuesSpec.h"
#include "JoplinCryptoSpec.h"
#include "JoplinRsaSpec.h"
#include "JoplinWebDavSpec.h"
#include "JoplinFileOpenerSpec.h"
#include "JoplinPrivacySpec.h"

using namespace rnoh;
using namespace facebook;

namespace {

class JoplinHarmonyTurboModuleFactoryDelegate
    : public TurboModuleFactoryDelegate {
 public:
  SharedTurboModule createTurboModule(Context ctx, const std::string& name)
      const override {
    if (name == "RNGetRandomValues") {
      return std::make_shared<NativeRNGetRandomValuesSpecJSI>(ctx, name);
    } else if (name == "JoplinCrypto") {
      return std::make_shared<NativeJoplinCryptoSpecJSI>(ctx, name);
    } else if (name == "JoplinRsa") {
      return std::make_shared<NativeJoplinRsaSpecJSI>(ctx, name);
    } else if (name == "JoplinWebDav") {
      return std::make_shared<NativeJoplinWebDavSpecJSI>(ctx, name);
    } else if (name == "JoplinFileOpener") {
      return std::make_shared<NativeJoplinFileOpenerSpecJSI>(ctx, name);
    } else if (name == "JoplinPrivacy") {
      return std::make_shared<NativeJoplinPrivacySpecJSI>(ctx, name);
    }
    return nullptr;
  }
};

} // namespace

std::unique_ptr<TurboModuleFactoryDelegate>
JoplinHarmonyCppPackage::createTurboModuleFactoryDelegate() {
  return std::make_unique<JoplinHarmonyTurboModuleFactoryDelegate>();
}
