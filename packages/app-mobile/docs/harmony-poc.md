# Joplin on HarmonyOS — POC

This document describes the minimal proof-of-concept for running the Joplin
mobile app (`packages/app-mobile`) on HarmonyOS NEXT using
[expo-harmony](https://github.com/renbaoshuo/expo-harmony) and
[RNOH](https://gitcode.com/oh-react-native/ohos_react_native) (React Native for
OpenHarmony).

It lives on the `harmony-poc` branch. It does **not** modify `dev`.
See [docs/harmony-compat.md](harmony-compat.md) for the version matrix, carried
patches and the upgrade policy.

## Goal / acceptance criteria

The POC is successful when, on a HarmonyOS NEXT device or emulator, the app:

1. Launches without a red box or crash.
2. Opens a notebook.
3. Shows the note list.
4. Renders a Markdown note in the viewer (headings, text, lists, code block).

Out of scope for the POC: sync, E2EE, editing/saving, camera, voice typing,
biometrics, alarms, share extension, "ignore TLS errors".

## Version baseline

`packages/app-mobile` stays on the same line as `dev`:

- **Expo SDK 57** (`expo@57.0.31`) with React 19.2.3 / React Native 0.86.3.
- **RNOH 0.86.1**, through `@expo-harmony/*@57.0.x-harmony.1`.
- **hermes-compiler 250829098.0.17**, matching the RNOH 0.86.1 HAR.

`expo-harmony` runs two React Native runtimes side by side and picks the right
one per platform, so iOS and Android builds keep using the standard SDK 57
toolchain unchanged.

## Toolchain prerequisites

- DevEco Studio 6.1.0+ with the HarmonyOS SDK, OHPM, Hvigor, and `hdc` on `PATH`.
- A HarmonyOS NEXT device or an emulator created in Device Manager.
- Node.js per the repo's `engines` requirement and the repo's Yarn 4
  (`.yarn/releases/yarn-4.16.0.cjs`).

`npx expo-harmony doctor` checks all of the above.

## Repository changes made for the POC

All changes are on `harmony-poc` and are additive/guarded so that
Android/iOS/web are unaffected.

- `packages/lib/shim.ts`: added `MobilePlatform.Harmony`.
- `packages/app-mobile/utils/platform.ts` (new): `isHarmony()` and
  `mobilePlatformFromPlatformOs()`, normalising RNOH's `Platform.OS`
  (`harmony`/`ohos`) to `MobilePlatform.Harmony`.
- `packages/app-mobile/utils/shim-init-react/*`: use the helper for
  `shim.mobilePlatform()`.
- `packages/app-mobile/utils/database-driver-react-native.ts`: HarmonyOS
  database directory under `RNFS.DocumentDirectoryPath` (no
  `SystemInformationPackage` on RNOH).
- `packages/app-mobile/utils/fs-driver/fs-driver-rn.ts`: `rn-fetch-blob` is
  required lazily and falls back to `@dr.pogodin/react-native-fs` on HarmonyOS;
  `getAppDirectoryPath()` uses `RNFS.DocumentDirectoryPath`.
- `packages/app-mobile/utils/shim-init-react/index.ts`: `rn-fetch-blob` is
  loaded lazily and blob/file helpers fall back to RNFS on HarmonyOS. On
  HarmonyOS, `shim.crypto` / `shim.randomBytes` load the crypto backend below
  instead of `react-native-quick-crypto`.
- `packages/app-mobile/services/e2ee/crypto.harmony.ts` (new): a minimal E2EE
  `Crypto` backend built on the `JoplinCrypto` TurboModule. Hermes on RNOH ships
  no WebCrypto and `react-native-quick-crypto` has no HarmonyOS implementation,
  so this implements `randomBytes` / `digest` (SHA-1/256/384/512) / `encrypt` /
  `decrypt` (AES-128/192/256-GCM) / PBKDF2 on top of the system
  `@ohos.security.cryptoFramework`. It reuses `cryptoShared.ts`'s
  `generateNonce` / `increaseNonce`.
- `packages/app-mobile/harmony-plugins/turbomodules/JoplinCryptoTurboModule.ets`
  + `JoplinCryptoSpec.*` (new): the ArkTS TurboModule and its paired C++ spec
  that expose those primitives over the RNOH bridge, plus their registration in
  `JoplinHarmonyPackage.ets` / `JoplinHarmonyCppPackage.cpp` and the
  `withJoplinHarmonyTurboModules` injection.
- `packages/app-mobile/services/e2ee/rsaDer.harmony.ts` (new): DER/JWK
  conversion and a `WebCryptoSlice` shim. `cryptoFramework` has no WebCrypto and
  no JWK support (only PEM/DER: X.509 SPKI, PKCS#8, PKCS#1), while Joplin's
  PPK "RsaV2"/"RsaV3" algorithms store keys as JWK and encrypt with
  RSA-OAEP(SHA-256). This module bridges the two so the shared
  `lib/services/e2ee/ppk/webCrypto/WebCryptoRsa` runs unchanged on HarmonyOS.
- `packages/app-mobile/services/e2ee/RSA.harmony.ts` (new): the HarmonyOS PPK
  provider. RsaV2/RsaV3 reuse `WebCryptoRsa` via the shim above; RsaV1 is a small
  native-backed provider that stores PKCS#1 PEM, matching
  `react-native-rsa-native` / `node-rsa`.
- `packages/app-mobile/harmony-plugins/turbomodules/JoplinRsaTurboModule.ets`
  + `JoplinRsaSpec.*` (new): the ArkTS TurboModule and its paired C++ spec that
  expose RSA key generation and RSA-OAEP/PKCS#1 encrypt/decrypt over the RNOH
  bridge (transformation `RSA<size>|PKCS1_OAEP|SHA256|MGF1_SHA256`), plus their
  registration in `JoplinHarmonyPackage.ets` / `JoplinHarmonyCppPackage.cpp`
  and the `withJoplinHarmonyTurboModules` injection.
- `packages/app-mobile/harmony-plugins/turbomodules/JoplinWebDavTurboModule.ets`
  + `JoplinWebDavSpec.*` (new): the ArkTS TurboModule and its paired C++ spec
  that send arbitrary HTTP methods via `@ohos.net.http`'s `customMethod`. RNOH's
  own networking layer only maps the RFC-standard methods, so WebDAV's
  `PROPFIND`/`MKCOL`/`MOVE` can't go through the normal `fetch`; this module
  fills that gap.
- `packages/app-mobile/utils/rnVersionInfo.harmony.ts` (new): Metro resolves
  this over `rnVersionInfo.ts` on HarmonyOS, reading the app version from the
  app/package manifests since there is no `react-native-version-info` native
  module.
- `packages/app-mobile/setupQuickActions.ts`: skipped on HarmonyOS
  (`react-native-quick-actions` has no RNOH implementation).
- `packages/app-mobile/utils/getVersionInfoText.ts`: HarmonyOS version line.
- `packages/app-mobile/utils/harmonySeed.ts` (new): dev-only seed that inserts
  one notebook + three Markdown notes the first time the app runs on HarmonyOS
  with an empty database.
- `packages/app-mobile/utils/buildStartupTasks.ts`: runs the seed before folders
  load; reads the version from the platform version-info module.
- `packages/app-mobile/app.json`: adds `harmony` to `platforms`, registers
  `@expo-harmony/prebuild-config` and `@expo-harmony/expo-build-properties`, and
  sets the `harmony` block (`bundleName`, `label`, `versionCode`).
- `packages/app-mobile/metro.config.js`: applies `withHarmonyConfig` only when
  `EXPO_METRO_TARGET=harmony`, and (base resolver only, so `fixedRuntime`
  stays `true`) redirects `@dr.pogodin/react-native-fs` to
  `@react-native-ohos/react-native-fs` on the `harmony` platform.
- `packages/app-mobile/package.json`: adds `doctor:harmony`, `prebuild:harmony`,
  `check:harmony`, `start:harmony`, `run:harmony` scripts.
- `packages/app-mobile/harmony-plugins/withJoplinHarmonyTurboModules.js` +
  `harmony-plugins/turbomodules/*` (new): config plugin that injects ArkTS
  TurboModule implementations and their paired C++ `ArkTSTurboModule` specs into
  the generated `harmony/` project, registering them in both `PackageProvider.ets`
  (via `withArkTSPackageProvider`) and `PackageProvider.cpp` (via
  `withCppPackageProvider`), and compiling the C++ sources through `withCMakeLists`.
  It fills the native-module gaps for stock JS packages that call
  `TurboModuleRegistry.getEnforcing(...)` with no HarmonyOS implementation:
  `RNGetRandomValues` (`react-native-get-random-values`). NetInfo, geolocation,
  permissions and the document picker use their published ports instead (see
  `docs/harmony-compat.md`).
- `@react-native-ohos/clipboard` (`1.17.0`) replaces the `RNCClipboard`
  TurboModule for `@react-native-clipboard/clipboard`: expo-harmony aliases the
  JS entry and links the prebuilt HAR. An app-level autolinking override adds
  `mainHarPath` because the package metadata omits it.
- `packages/app-mobile/harmony-plugins/withJoplinHarmonyScaffold.js` (new):
  config plugin that owns the generated-app changes expo-harmony does not
  provide: permission `$string:` reasons (`withStrings`), the ArkWeb lazy engine
  init in `EntryAbility.onCreate`, the `onBackPress()` override in
  `pages/Index.ets`, the icon fonts (`rawfile/fonts` +
  `fontResourceByFontFamily`), and removal of `signingConfig` from
  `build-profile.json5` so `prebuild --check` is independent of local signing
  material.
- `packages/app-mobile/utils/pickDocument.harmony.ts` (new): Metro resolves this
  over `pickDocument.ts` on HarmonyOS. The default module uses
  `@react-native-documents/picker`, which has no RNOH support (`pick()` throws
  "Cannot read property 'allFiles' of undefined" and its TurboModule is never
  registered). The Harmony file calls `expo-document-picker`, whose ArkTS
  implementation (`@expo-harmony/expo-document-picker`) wraps
  `@ohos.file.picker`; `copyToCacheDirectory` returns a `file://` URI in the app
  cache directory that the RNFS-based fs driver can read.
- `@expo-harmony/expo-print` (`57.0.2-harmony.1`): the HarmonyOS port of
  `expo-print`, used by the upstream 3.8 "share/print note" flow. Expo
  autolinking registers `ExpoPrintModule`, so no app-level override is needed;
  devices without the print framework reject with `ERR_PRINT_UNAVAILABLE`.
- `packages/app-mobile/harmony-plugins/turbomodules/JoplinFileOpenerTurboModule.ets`
  + `JoplinFileOpenerSpec.*` (new): starts the system viewer for note
  attachments (`ohos.want.action.viewData`, app file URI, read-permission flag).
  `commands/util/showResource.harmony.ts` replaces the default
  `react-native-file-viewer` call (no HarmonyOS port) and falls back to the share
  sheet when no ability can open the type.
- `scripts/patch-react-native-fs.mjs` (new): the RNFS Harmony port decoded base64
  writes and then converted them to UTF-8, so `appendFile()` corrupted binary
  data at multi-byte boundaries. JEX export appends its tar through that call, so
  exporting a library with non-ASCII notes produced an invalid `.jex` and
  importing it failed with `Invalid tar header`. The postinstall patch writes the
  decoded bytes as-is.
- `scripts/patch-expo-audio.mjs` (new): the port aborts
  `prepareToRecordAsync()` when `AVRecorder.setWillMuteWhenInterrupted()` is
  rejected (`not permit in current state`), so recording never started. The
  postinstall patch makes that optional call non-fatal.
- `packages/app-mobile/utils/shareFile.ts`: on HarmonyOS the shared file URL is
  built as an app file URI (`file://<bundleName>/<path>`) instead of a bare
  sandbox path (`file://<path>`). The system share sheet drops records whose
  `uri` is not an app file URI (`getShareData error Parse data failed`,
  `uris not permissioned`), so exports were silently cancelled. The
  platform-specific `shareFile.harmony.ts` stub was removed and the real
  `react-native-share` implementation is used via
  `@react-native-ohos/react-native-share`.
- `packages/app-mobile/utils/fs-driver/fs-driver-rn.ts`: `appendFile` creates the
  file when it does not exist. The HarmonyOS RNFS `appendFile` opens with
  `APPEND` only (no `CREATE`), so the first `tarCreate` write of a `.jex` export
  failed with "No such file or directory".
- `packages/app-mobile/package.json` (`expo.autolinking.harmony.modules`): the
  HarmonyOS `@react-native-ohos/react-native-safe-area-context` package ships its
  HAR but omits the `harmony.autolinking` metadata block that RNOH autolinking
  requires, so it was silently dropped from the generated project. Without the
  native `RNCSafeAreaProvider` component, `react-native-safe-area-context`'s
  `SafeAreaProvider` never receives insets and renders `null`, blanking the whole
  UI. The sidecar entry registers `SafeAreaViewPackage` (ArkTS) plus the paired
  C++ package so autolinking picks the HAR up.
- `packages/app-mobile/harmony-plugins/anchor.js` (new): every plugin matches
  expo-harmony template anchors with `requireString`/`replaceOnce`. A missing or
  duplicated anchor fails `prebuild` with the file and plugin name instead of
  silently skipping the injection (which is how SDK 57 dropped
  `JoplinHarmonyPackage` from the package provider).
- `packages/app-mobile/babel.config.js`: disables Babel runtime externalization
  for Metro script sources so the injected `expo/virtual/streams.js` prelude
  doesn't `require` before Metro's module system exists.
- `package.json` (`resolutions`) +
  `.yarn/patches/@react-native-oh-react-native-harmony-npm-0.86.1-*.patch`:
  RNOH 0.86.1 re-exported `unstable_batchedUpdates` from `RendererProxy`, but
  React 19 removed it from the renderer, so it was `undefined` and react-redux 8
  threw on every store notification (blank UI). The patch restores upstream
  React Native's no-op `unstable_batchedUpdates`, and the version-less
  resolution applies it to every hoisted copy.
- `packages/app-mobile/utils/buildStartupTasks.ts`: `set up E2EE` now loads the
  HarmonyOS PPK provider (`RSA.harmony.ts`) instead of
  `RSA.react-native.ts`, so the master-key sync middleware, sharing, the
  decryption worker, and the on-device RSA/crypto integration tests all run on
  HarmonyOS. Only `set up voice typing` is still skipped
  (`@joplin/whisper-voice-typing` is a Nitro module with no RNOH implementation).
- `packages/app-mobile/utils/shim-init-react/index.ts`: `shim.fetchBlob` /
  `shim.uploadBlob` use React Native's `XMLHttpRequest` on HarmonyOS instead of
  `rn-fetch-blob` (which is unavailable there). Downloads are read as an
  `ArrayBuffer` and written via RNFS; uploads read the file as base64 and send
  an `ArrayBuffer` body (RNOH's network layer accepts only string/ArrayBuffer
  bodies, not `{uri}` streaming). Without this, WebDAV/Joplin Server sync fails
  when uploading resource blobs (`Cannot read property 'DocumentDir' of null`).
  On HarmonyOS, `shim.fetch` also routes WebDAV's `PROPFIND`/`MKCOL`/`MOVE`
  through the `JoplinWebDav` TurboModule and keeps using RN `fetch` for the
  standard methods.
- `packages/app-mobile/utils/checkPermissions.ts` + `components/screens/Note/Note.tsx`:
  route permission requests through the `JoplinPermissions` TurboModule on
  HarmonyOS. RNOH doesn't ship React Native's `PermissionsAndroid` (the export
  is `undefined`), so the previous code that read
  `PermissionsAndroid.PERMISSIONS.X` at the call site crashed on startup
  (`Cannot read property 'PERMISSIONS' of undefined`). The call sites now pass a
  plain permission string, and HarmonyOS maps it to the OS permission name(s)
  (e.g. `ACCESS_FINE_LOCATION` -> `APPROXIMATELY_LOCATION` + `LOCATION`, which
  must be requested together). This un-gates the geolocation feature on
  HarmonyOS, which was previously skipped.
- `packages/lib/models/utils/getCollator.ts`: falls back to
  `String.prototype.localeCompare` when `Intl` is unavailable (RNOH's Hermes
  build ships without it). `packages/lib/versionInfo.ts` uses it instead of
  `Intl.Collator`, which crashed the config screen on HarmonyOS.

## Step-by-step

### 1. Add the HarmonyOS dependencies

```bash
cd packages/app-mobile
# expo-harmony CLI + CNG + metro config
yarn add -D @expo-harmony/cli@57.0.31-harmony.1
yarn add @expo-harmony/metro-config @expo-harmony/expo \
  @expo-harmony/expo-modules-core @expo-harmony/expo-modules-autolinking \
  @expo-harmony/prebuild-config @expo-harmony/expo-build-properties \
  @expo-harmony/expo-asset @expo-harmony/expo-constants \
  @expo-harmony/expo-sqlite @expo-harmony/expo-audio @expo-harmony/expo-camera \
  @expo-harmony/expo-image-manipulator @expo-harmony/expo-local-authentication

# RNOH runtime (must match the CLI version)
yarn add @react-native-oh/react-native-harmony@0.86.1 \
  @react-native-oh/react-native-harmony-cli@0.86.1

# RNOH-adapted community libs used by the POC
yarn add @react-native-ohos/react-native-safe-area-context \
  @react-native-ohos/react-native-svg \
  @react-native-ohos/react-native-webview \
  @react-native-ohos/react-native-fs \
  @react-native-ohos/react-native-device-info \
  @react-native-ohos/react-native-localize \
  @react-native-ohos/@react-native-community/netinfo

# second React instance for RNOH
yarn add react-harmony@npm:react@19.2.3
```

`yarn add @react-native-ohos/@react-native-community/netinfo` — use the exact
package name published for that library; check `expo-harmony modules list`
output for the canonical names.

### 2. Generate the HarmonyOS native project (CNG)

```bash
cd packages/app-mobile
npx expo-harmony prebuild
npx expo-harmony doctor
```

`harmony/` is generated and should be git-ignored (add `/harmony/` to
`packages/app-mobile/.gitignore`). Do not hand-edit managed files; use
`patch-project` for customisations.

### 3. Build, install, and run

```bash
cd packages/app-mobile
npx expo-harmony run            # builds debug HAP, installs, starts Metro
# or, if Metro is already running:
npx expo-harmony run --no-bundler
```

> **构建约束**：不要擅自清空缓存或生成目录（`harmony/`、`oh_modules`、`.ohpm`、构建产物等），必须先申请。优先用 `prebuild --no-clean` 复用现有工程，并尽可能基于现成的 `oh_modules` 做增量构建。注意 `expo-harmony prebuild`（不带 `--no-clean`）会先清空 `harmony/` 并删除 `oh_modules`，之后 `ohpm install` 可能因软件仓库不可用而无法恢复。

## Verification

All four acceptance criteria above were verified on the HarmonyOS emulator
(x86_64) with `hdc`/`hilog` and screenshots:

- Launches without a red box or crash; startup completes
  (`Application initialized`) and all `buildStartupTasks/*` tasks finish. The
  injected TurboModules register (`Creating Turbo Module:
  RNGetRandomValues/JoplinCrypto/JoplinRsa/JoplinWebDav`) and the autolinked
  ports (netinfo, geolocation, permissions, document picker) load without the
  `TurboModuleRegistry.getEnforcing` crash.
- The "Harmony POC" notebook with three seed notes appears, and the main screen
  renders (not blank): the SideMenu, header, and note list draw, and `hilog`
  shows `RNCSafeAreaProvider` mounts with real `initialWindowMetrics`.
- Opening a note renders its Markdown body (headings, lists, code block,
  blockquote, checkboxes): `hilog` shows `CreateNWeb ... successfully` and the
  renderer logs `Render complete.`.
- Icon fonts render (FontAwesome5/Ionicons/MaterialDesignIcons); `hilog` shows
  `RegisterTypeface ... Font Awesome 5 Free / Ionicons / Material Design Icons`.
- The HarmonyOS back gesture/button is forwarded to RN's `BackHandler`, so it
  closes the side menu / pops navigation instead of quitting the app directly.
- "Export all notes as JEX" writes the archive and opens the system share sheet
  (the file lands in the device Downloads folder); "Import" opens the system
  document picker, copies the selected file into the sandbox, and imports it.
- The crypto backend round-trips on-device: `randomBytes` returns the requested
  length, `digest(SHA-256, "abc")` matches the known vector, and an AES-256-GCM
  `encrypt` → `decrypt` returns the original plaintext. The ciphertext also
  decrypts under Node's `crypto` (OpenSSL), confirming interoperability with
  the crypto stack Joplin syncs against.
- The RSA PPK backend interops with the desktop stack: the on-device startup
  tests (`ppkTestUtils` / `cryptoTestUtils`) decrypt and re-encrypt the
  Node-generated `desktopData` (RsaV1 + WebCrypto) and `mobileData` fixtures,
  and the AES backend decrypts the Node-generated `cryptoTestUtils` vectors
  (StringV1/KeyV1/FileV1). Conversely, Node decrypts the on-device ciphertext
  (verified with `node-rsa` for RsaV1 and `crypto.subtle` for RsaV2).
- End-to-end E2EE + WebDAV sync was exercised against a real WebDAV server with
  the master key loaded: encrypted folders/notes/revisions (`.md`) and encrypted
  resource blobs (`.resource/<id>`) are uploaded, and the blobs are the expected
  AES-GCM ciphertext (verified by downloading them back). A full two-way sync
  then pulled an existing library down from WebDAV (87 notes / 19 folders / 18
  resources) and decrypted every note (`encryption_applied = 0` throughout).
  Note: the emulator has no global IPv6, so a WebDAV host must resolve to (or be
  configured as) an IPv4 address it can reach.
- Geolocation works end-to-end: a temporary on-device self-test requested
  `APPROXIMATELY_LOCATION` + `LOCATION` through `JoplinPermissions`, the system
  permission dialog appeared, and after granting,
  `@react-native-community/geolocation` returned real coordinates (lat/long) via
  `RNCGeolocation`. This also requires the emulator's **system** Location switch
  (Settings > 位置 > 访问我的位置) to be on; the side-panel GPS simulator alone
  is not enough, and with the system switch off the OS reports `3301100`
  ("The location switch is off") and silently denies the permission request.
- The camera pipeline is only partially reachable on the emulator: the
  `ExpoCamera` module loads, `CameraView.isAvailableAsync()` returns `true`, the
  camera permission dialog appears via `useCameraPermissions()` (expo-camera's
  own hook, independent of `JoplinPermissions`), and the `CameraView` component
  mounts. **Preview startup then fails** with
  `ExpoCameraError: The selected camera does not expose a JPEG photo profile.`
  The emulator's cameras (`lcam001`/`lcam002`) expose only `CAMERA_FORMAT_RGBA_8888`
  (`3`) photo profiles through `getSupportedOutputCapability(...NORMAL_PHOTO)`,
  while `@expo-harmony/expo-camera`'s `initializePreview` filters for
  `CAMERA_FORMAT_JPEG` (`2000`) only. See the 踩坑 entry below.

Static checks:

- `yarn tsc` and `yarn test` pass in `packages/app-mobile`.
- `npx expo-harmony doctor` reports the POC's dependencies as supported.
- `npx expo-harmony prebuild --check` reports the CNG output as up to date.

## 踩坑日记 / implementation notes

Notes from building the TurboModules and the E2EE crypto/PPK backends. These
are the non-obvious things that cost time, kept here so the next change to the
Harmony native layer doesn't rediscover them.

- **`expo-harmony run` does not re-run CNG injection.** The `harmony/` tree is
  generated once; `harmony-plugins/withJoplinHarmonyTurboModules.js` only runs
  during `expo-harmony prebuild`. After editing any
  `harmony-plugins/turbomodules/*.ets` / `*.cpp` source you **must** run
  `npx expo-harmony prebuild .` before `expo-harmony run`, otherwise the build
  silently compiles the stale copy (e.g. an old `methodMap_` arity) and the new
  code never ships.
- **`hdc shell hilog` buffers rotate quickly.** The startup integration tests
  (`RSA Tests:` / `Crypto Tests:`) log during the first ~30s and scroll out of
  the default buffer. Poll `hdc shell hilog -x | grep ...` in a loop right after
  relaunching, or reset with `hdc shell hilog -r` first.
- **`apply_patch` resolves paths relative to the shell cwd, not the repo.** A
  `*** Add File: packages/app-mobile/...` patch run from a cwd outside the
  `joplin/` checkout lands in the wrong tree, and the later `require(...)` blows
  up with "Unable to resolve module" (a red box that nukes startup) even though
  the import path looks right. Double-check the file location after adding
  Harmony-only modules.
- **`cryptoFramework` has no WebCrypto and no JWK**, only PEM/DER
  (X.509 SPKI, PKCS#8, PKCS#1). Joplin's PPK RsaV2/RsaV3 store keys as JWK, so
  the JWK<->DER conversion must live in JS (`services/e2ee/rsaDer.harmony.ts`).
- **RSA OAEP digest/MGF1 digest go in the `createCipher` transformation
  string**, not in `setCipherSpec`: use
  `RSA<size>|PKCS1_OAEP|SHA256|MGF1_SHA256`. `setCipherSpec` only accepts
  `OAEP_MGF1_PSRC_UINT8ARR` (pSource); the digest/MGF items are read-only.
- **`getEncodedPem('PKCS1')` is silently ignored on this device (API 24).** It
  returns X.509 (public) / PKCS#8 (private) PEM regardless. Emit PKCS#1 PEM in
  JS from the JWK when the legacy RsaV1 path needs it, and convert back to
  X.509/PKCS#8 at the native boundary (`cryptoFramework` also rejects PKCS#1 PEM
  on import here).
- **`Base64Helper.decodeSync('')` throws** ("length greater than 0"). AES-GCM
  uses an empty AAD by default, so the ArkTS side must special-case the empty
  string (`decode()` helper in `JoplinCryptoTurboModule.ets`).
- **DER INTEGER encoding is two's-complement.** When converting JWK
  (unsigned base64url) to DER, prepend a `0x00` byte if the high bit is set, and
  strip leading zeros when converting back.
- **A BIT STRING starts with an unused-bits byte** (always `0x00` for RSA
  keys); skip it before parsing the inner RSAPublicKey SEQUENCE.
- **lazy-loaded crypto modules**: `JoplinRsa` registers lazily (only when
  `RSA.harmony.ts` is first required from `buildStartupTasks`), so it won't show
  in the early `Creating Turbo Module:` log unless an RSA code path actually
  runs.
- **RNOH's network layer can't stream file uploads.** It accepts only string or
  ArrayBuffer request bodies — `{uri: 'file://...'}` (RNFetchBlob-style
  streaming) is not supported. So `shim.uploadBlob` must read the file into
  memory and send an ArrayBuffer; `shim.fetchBlob` must request
  `responseType = 'arraybuffer'` and write via RNFS. `rn-fetch-blob` is also
  empty on HarmonyOS, so any leftover `getRNFetchBlob().fs.dirs` access throws
  `Cannot read property 'DocumentDir' of null`.
- **The emulator has no usable global IPv6.** `dav.<domain>` resolved only to an
  AAAA record, so the device reported `TypeError: Network request failed` even
  though it had internet. Verify with `hdc shell ping <host>`; point the WebDAV
  config at an IPv4 address the emulator can reach.
- **RNOH's networking layer only supports the RFC-standard HTTP methods.** Its
  `NetworkingTurboModule` maps only OPTIONS/GET/HEAD/POST/PUT/DELETE/TRACE/
  CONNECT/PATCH and never sets `http.HttpRequestOptions.customMethod`, so
  WebDAV's `PROPFIND`/`MKCOL`/`MOVE` fail (older RNOH silently passed
  `undefined` and the request errored; 0.84.4 reports `Unsupported HTTP
  method`). HarmonyOS itself supports arbitrary methods via `customMethod`
  (since API 23), so the fix is a Joplin-owned TurboModule
  (`JoplinWebDavTurboModule.ets`) that calls `@ohos.net.http` directly. This is
  still true as of RNOH `0.84.4` and the upstream 0.88.0-rc line.
- **RNOH doesn't export `PermissionsAndroid` at all** — `require('react-native')
  .PermissionsAndroid` is `undefined` on HarmonyOS, not the Android stub that
  returns `false`. So even reading `PermissionsAndroid.PERMISSIONS.X` at a call
  site crashes the JS bundle (`Cannot read property 'PERMISSIONS' of undefined`).
  Swap such call sites to plain permission strings and resolve a Joplin-owned
  `JoplinPermissions` TurboModule on HarmonyOS.
- **The HarmonyOS emulator's side-panel GPS simulator is not the system location
  switch.** Enabling the former still leaves `geoLocationManager` reporting
  `3301100 The location switch is off`, and `requestPermissionsFromUser` for
  `LOCATION` then returns `never_ask_again` **without a dialog** (the OS won't
  prompt while the master switch is off). Turn on Settings > 位置 > 访问我的位置
  (or `aa start -b com.huawei.hmos.settings -a
  com.huawei.hmos.settings.MainAbility -U location_manager_settings` and tap the
  toggle). Once the switch is on, the app must be **reinstalled** (not just
  restarted) to clear the cached "denied without dialog" state so the system
  permission dialog appears again.
- **expo-camera preview requires a JPEG photo profile that the emulator's virtual
  camera doesn't expose.** `@expo-harmony/expo-camera`'s `initializePreview`
  filters `getSupportedOutputCapability(device, SceneMode.NORMAL_PHOTO).photoProfiles`
  down to `CameraFormat.CAMERA_FORMAT_JPEG` (`2000`) and throws
  `ERR_CAMERA_UNSUPPORTED_PROFILE` ("The selected camera does not expose a JPEG
  photo profile.") when that list is empty. On the emulator both cameras report
  only `CAMERA_FORMAT_RGBA_8888` (`3`), so preview never starts (black screen +
  spinner). This is a limitation of the emulator/port, not of Joplin's code;
  whether a real device exposes a JPEG profile is unverified. Separately, Joplin's
  `Camera/index.tsx` always enables `barcodeScannerSettings`, and the HarmonyOS
  port rejects live CameraView barcode scanning, emitting an extra
  `onMountError` ("Live CameraView barcode scanning is unavailable...").
- **RNOH codegen rewrote every generated file on each build.** Its
  `saveCodegenResult` (`@react-native-oh/react-native-harmony-cli`) deleted the generated C++/ETS
  output directories and wrote all files again, so Ninja treated every generated
  header as changed and recompiled ~250 C++ TUs even with no source changes
  (x86-only no-op: 1m50s, mostly Ninja). The Yarn patch
  `@react-native-oh-react-native-harmony-cli-npm-0.86.1-7e0822fd2e.patch` writes
  a file only when its content differs and removes only stale files. With it, a
  no-op x86 build is ~11s total (CMake up-to-date 13ms, Ninja 566ms). The newer
  CLT 26.0.1.450 (hvigor 6.26.22) does not change this: codegen lives in the
  RNOH npm package, and its hvigor native logic is unchanged.

## Known gaps / follow-ups

- `expo-camera` is wired up (module, permission, view all work) but preview
  cannot start on the emulator because its virtual camera exposes no JPEG photo
  profile (see the 踩坑 entry); confirming preview/photography on a real device
  is still open. `expo-audio`, `expo-image-manipulator`, and
  `expo-local-authentication` Harmony support must still be confirmed via
  `expo-harmony modules list`; the POC only hard-depends on `expo-sqlite` and
  the WebView.
- Sync and E2EE require adapting `react-native-quick-crypto`,
  `react-native-rsa-native`, and `react-native-securerandom` for RNOH. The
  symmetric crypto backend (`crypto.harmony.ts`) and the RSA PPK backend
  (`RSA.harmony.ts`) exist and pass the on-device interop tests; a full
  end-to-end sync + E2EE flow has not been exercised against a real sync target
  yet.
- The POC now tracks the `dev` baseline (RN 0.86.3 / SDK 57 / RNOH 0.86.1).
  A HarmonyOS build of `react-native-quick-crypto` exists
  (`@hxa-rn/react-native-quick-crypto`), so the bespoke `JoplinCrypto` /
  `JoplinRsa` TurboModules can be retired once the E2EE vectors and a WebDAV
  sync pass on device.
