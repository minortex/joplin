/*
 * C++ half of the `JoplinRsa` TurboModule (see JoplinRsaSpec.h). Every method
 * is Promise-returning; the arities match the ArkTS methods in
 * JoplinRsaTurboModule.ets.
 */
#include "JoplinRsaSpec.h"

using namespace rnoh;
using namespace facebook;

NativeJoplinRsaSpecJSI::NativeJoplinRsaSpecJSI(
    const ArkTSTurboModule::Context ctx,
    const std::string name)
    : ArkTSTurboModule(ctx, name) {
  methodMap_ = {
      ARK_ASYNC_METHOD_METADATA(generateKeyPair, 3),
      ARK_ASYNC_METHOD_METADATA(oaepEncrypt, 3),
      ARK_ASYNC_METHOD_METADATA(oaepDecrypt, 3),
      ARK_ASYNC_METHOD_METADATA(pkcs1Encrypt, 3),
      ARK_ASYNC_METHOD_METADATA(pkcs1Decrypt, 3),
  };
}
