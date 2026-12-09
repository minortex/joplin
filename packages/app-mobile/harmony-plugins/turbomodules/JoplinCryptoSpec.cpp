/*
 * C++ half of the `JoplinCrypto` TurboModule (see JoplinCryptoSpec.h). Every
 * method is Promise-returning; the arities match the ArkTS methods in
 * JoplinCryptoTurboModule.ets.
 */
#include "JoplinCryptoSpec.h"

using namespace rnoh;
using namespace facebook;

NativeJoplinCryptoSpecJSI::NativeJoplinCryptoSpecJSI(
    const ArkTSTurboModule::Context ctx,
    const std::string name)
    : ArkTSTurboModule(ctx, name) {
  methodMap_ = {
      ARK_ASYNC_METHOD_METADATA(randomBytes, 1),
      ARK_ASYNC_METHOD_METADATA(digest, 2),
      ARK_ASYNC_METHOD_METADATA(pbkdf2, 5),
      ARK_ASYNC_METHOD_METADATA(aesGcmEncrypt, 6),
      ARK_ASYNC_METHOD_METADATA(aesGcmDecrypt, 7),
  };
}
