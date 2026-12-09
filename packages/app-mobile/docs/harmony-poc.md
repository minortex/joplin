# Joplin on HarmonyOS — POC

This document describes the minimal proof-of-concept for running the Joplin
mobile app (`packages/app-mobile`) on HarmonyOS NEXT using
[expo-harmony](https://github.com/renbaoshuo/expo-harmony) and
[RNOH](https://gitcode.com/oh-react-native/ohos_react_native) (React Native for
OpenHarmony).

It lives on the `harmony-poc` branch. It does **not** modify `dev`.

## Goal / acceptance criteria

The POC is successful when, on a HarmonyOS NEXT device or emulator, the app:

1. Launches without a red box or crash.
2. Opens a notebook.
3. Shows the note list.
4. Renders a Markdown note in the viewer (headings, text, lists, code block).

Out of scope for the POC: sync, E2EE, editing/saving, camera, voice typing,
biometrics, alarms, share extension, "ignore TLS errors".

## Why a downgrade

`dev` currently tracks **RN 0.86.3 / Expo SDK 57**. The HarmonyOS ecosystem is
not there yet:

- RNOH's published stable line is **0.84.x**; 0.86 is still being adapted.
- `expo-harmony` currently targets **Expo SDK 55 + RNOH 0.84.1**.

So the POC pins `packages/app-mobile` to the **Expo SDK 55 / RN 0.83.x** line and
uses **RNOH 0.84.1** for the Harmony target. `expo-harmony` runs two React
Native runtimes side by side and picks the right one per platform, so iOS and
Android builds keep using the Expo SDK 55 toolchain unchanged.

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
  loaded lazily and blob/file helpers fall back to RNFS on HarmonyOS. The E2EE
  crypto stack is only loaded off HarmonyOS, which skips E2EE entirely.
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
  `RNCClipboard` (`@react-native-clipboard/clipboard`), `RNCNetInfo`
  (`@react-native-community/netinfo`), `RNCGeolocation`
  (`@react-native-community/geolocation`), and `RNGetRandomValues`
  (`react-native-get-random-values`). The same plugin also injects
  `JoplinDocumentPicker`, a Joplin-owned TurboModule backed by
  `@ohos.file.picker` (see `pickDocument.harmony.ts` below).
- `packages/app-mobile/utils/pickDocument.harmony.ts` (new): Metro resolves this
  over `pickDocument.ts` on HarmonyOS. The default module uses
  `@react-native-documents/picker`, which has no RNOH support (`pick()` throws
  "Cannot read property 'allFiles' of undefined" and its TurboModule is never
  registered). The replacement calls the `JoplinDocumentPicker` TurboModule,
  which opens the system document picker and copies each selection into the app
  cache directory so the JS filesystem layer can read it.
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
- `packages/app-mobile/harmony-plugins/withJoplinHarmonyFonts.js` (new): config
  plugin that copies the icon `.ttf` files used by Joplin into
  `rawfile/fonts/` (via `withRawfile`) and injects them into the generated
  `PackageProvider.ets`'s `fontResourceByFontFamily` (via
  `withArkTSPackageProvider`). `@react-native-vector-icons/*` has no HarmonyOS
  support: on HarmonyOS its components set `fontFamily` to the font's PostScript
  name (`FontAwesome5Free-Solid`, `Ionicons`, `MaterialDesignIcons`, ...), and
  RNOH never registers those families, so every icon rendered as a tofu box.
- `packages/app-mobile/harmony-plugins/withJoplinHarmonyWebView.js` (new):
  config plugin that injects
  `WebCookieManager.setLazyInitializeWebEngine(true)` at the start of the
  generated `EntryAbility.onCreate` (via `withEntryAbility`). Without it, RNOH's
  networking layer (which reads cookies on every request because RN's
  `XMLHttpRequest` defaults `withCredentials` to `true`) initialises the ArkWeb
  engine during startup on a worker thread. The note WebView is created later on
  the UI thread, where `CreateNWeb` then sees CEF as already initialised and
  fails (`CreateNWeb: fail to create nweb instance` /
  `NWebImpl::InitWebEngine, isReady:0`), leaving the note body blank. The lazy
  flag defers the engine init to the first `<Web>` component.
- `packages/app-mobile/harmony-plugins/withJoplinHarmonyBackButton.js` (new):
  config plugin that adds an `onBackPress()` method to the generated
  `pages/Index.ets` (`@Entry` page, via `withIndexPage`) that calls
  `RNOHCoreContext.dispatchBackPress()` and returns `true`. RNOH's `RNAbility`
  never forwards the HarmonyOS back gesture/button to JS, so without this the
  back press bypassed RN entirely: Joplin's JS `BackButtonService` (which closes
  the side menu, pops navigation, or exits at the root) never ran, and the
  ability was moved straight to the background. The `@Entry` page's
  `onBackPress` is the hook RNOH expects; `UIAbility.onBackPressed()` is not
  (returning `true` there only moves the ability to the background instead of
  consuming the back press).
- `packages/app-mobile/babel.config.js`: disables Babel runtime externalization
  for Metro script sources so the injected `expo/virtual/streams.js` prelude
  doesn't `require` before Metro's module system exists.
- `packages/app-mobile/utils/buildStartupTasks.ts` and `root.tsx`: on HarmonyOS,
  skip the startup tasks / store side effects that pull in the E2EE crypto stack
  (Nitro/quick-crypto) — `set up E2EE`, `set up sharing`, `set up voice typing`,
  `run startup tests`, the master-key sync middleware, and the decryption worker
  start. The POC doesn't use E2EE, sync, sharing, or voice typing.
- `packages/app-mobile/components/screens/Note/Note.tsx`: skip the geolocation
  permission request on HarmonyOS, where `PermissionsAndroid` is undefined and
  the request would crash when opening a note.
- `packages/lib/models/utils/getCollator.ts`: falls back to
  `String.prototype.localeCompare` when `Intl` is unavailable (RNOH's Hermes
  build ships without it). `packages/lib/versionInfo.ts` uses it instead of
  `Intl.Collator`, which crashed the config screen on HarmonyOS.

## Step-by-step

### 1. Downgrade the app to the POC baseline

```bash
cd packages/app-mobile
node scripts/downgrade-to-sdk55.js   # rewrites package.json to the SDK 55 line
cd ../.. && yarn install
```

See `packages/app-mobile/scripts/downgrade-to-sdk55.js` for the exact version
set. Because `expo-harmony`'s peer deps are exact, do not run
`expo install --fix` afterwards.

### 2. Add the HarmonyOS dependencies

```bash
cd packages/app-mobile
# expo-harmony CLI + CNG + metro config
yarn add -D @expo-harmony/cli
yarn add @expo-harmony/metro-config @expo-harmony/expo \
  @expo-harmony/expo-modules-core @expo-harmony/expo-modules-autolinking \
  @expo-harmony/prebuild-config @expo-harmony/expo-build-properties \
  @expo-harmony/expo-sqlite @expo-harmony/expo-audio @expo-harmony/expo-camera \
  @expo-harmony/expo-image-manipulator @expo-harmony/expo-local-authentication

# RNOH runtime (must match the CLI version)
yarn add @react-native-oh/react-native-harmony@0.84.1 \
  @react-native-oh/react-native-harmony-cli@0.84.1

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

### 3. Generate the HarmonyOS native project (CNG)

```bash
cd packages/app-mobile
npx expo-harmony prebuild
npx expo-harmony doctor
```

`harmony/` is generated and should be git-ignored (add `/harmony/` to
`packages/app-mobile/.gitignore`). Do not hand-edit managed files; use
`patch-project` for customisations.

### 4. Build, install, and run

```bash
cd packages/app-mobile
npx expo-harmony run            # builds debug HAP, installs, starts Metro
# or, if Metro is already running:
npx expo-harmony run --no-bundler
```

## Verification

All four acceptance criteria above were verified on the HarmonyOS emulator
(x86_64) with `hdc`/`hilog` and screenshots:

- Launches without a red box or crash; startup completes
  (`Application initialized`) and all `buildStartupTasks/*` tasks finish. The
  four injected TurboModules register
  (`Creating Turbo Module: RNCClipboard/RNCNetInfo/RNCGeolocation/RNGetRandomValues`)
  without the `TurboModuleRegistry.getEnforcing` crash.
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

Static checks:

- `yarn tsc` and `yarn test` pass in `packages/app-mobile`.
- `npx expo-harmony doctor` reports the POC's dependencies as supported.
- `npx expo-harmony prebuild --check` reports the CNG output as up to date.

## Known gaps / follow-ups

- `expo-sqlite`, `expo-audio`, `expo-camera`, `expo-image-manipulator`, and
  `expo-local-authentication` Harmony support must be confirmed via
  `expo-harmony modules list`; the POC only hard-depends on `expo-sqlite` and
  the WebView.
- Sync and E2EE require adapting `react-native-quick-crypto`,
  `react-native-rsa-native`, and `react-native-securerandom` for RNOH.
- When RNOH 0.86 stabilises and `expo-harmony` follows, re-evaluate moving the
  POC from 0.84.1 back onto the `dev` baseline (RN 0.86.3 / SDK 57).
