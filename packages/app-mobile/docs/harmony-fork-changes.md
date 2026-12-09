# HarmonyOS fork change registry

Every change this fork carries against upstream `laurent22/joplin`, why it is
needed, and how it goes away. Read this before and during `git rebase
origin/dev`: a conflict is only a conflict in four files, but an upstream edit
to any file in section 2 can merge cleanly and still break HarmonyOS.

Keep this file in the same commit as any change that adds, removes or moves an
entry. `harmony-compat.md` tracks versions; this file tracks code.

## 1. New Harmony-only files (low merge risk)

| Path | What | Removal condition |
| --- | --- | --- |
| `packages/app-mobile/harmony-plugins/` | CNG scaffold plugin and the `Joplin*` TurboModules (`WebDav`, `FileOpener`, `Rsa`, `Crypto`, `Privacy`, `RNGetRandomValues`) plus their C++ specs | Upstream/RNOH ships the same native capability |
| `packages/app-mobile/scripts/harmony-*.sh/js` | `harmony-env`, `verify`, `smoke`, `functional-test`, shared utils | Never (fork tooling) |
| `packages/app-mobile/scripts/patch-*.mjs` + `patches/` | Postinstall HAR patches, each with its own README and removal condition | Per-patch condition in the README |
| `packages/app-mobile/*.harmony.ts`, `utils/*.harmony.ts`, `services/*.harmony.ts`, `commands/util/*.harmony.ts` | Metro platform overrides for modules RNOH lacks | The RNOH port becomes good enough to use upstream's file |
| `packages/app-mobile/app.config.js` | Injects `EXPO_HARMONY_SIGNING_CONFIG_FILE` into the app config | Signing moves out of the config plugin |
| `packages/app-mobile/assets/rebrand/` | Joplite icon (Expo base icon + Harmony layered foreground/background) | Rebrand is reverted |
| `packages/app-mobile/signing/*.cer/.p7b` | Public release certificate/profile referenced by the local (uncommitted) `signing/*.json5` | Builds sign elsewhere |
| `packages/app-mobile/docs/harmony-*.md` | POC notes, compatibility matrix, this registry | Never |
| `.yarn/patches/@react-native-oh-*.patch` | RNOH fixes carried until the next RNOH release | See `harmony-compat.md` |
| `TODO.md` | AGC review follow-ups | Review items are closed |

## 2. Upstream files we modify (merge-risk list)

High risk = large insertion or a code path upstream is actively changing; after
every rebase, manually exercise the listed behaviour.

| File | Change | Why | Exit / upstream condition |
| --- | --- | --- | --- |
| `package.json` (root) | `harmony:*` scripts; RNOH patch resolutions; cspell dictionary5 | Fork entry points | Never for scripts; resolutions go with the `.yarn/patches` |
| `cspell.json` | Registers `dictionary5` (Harmony vocabulary) | Spellcheck | Never |
| `yarn.lock` | Expo SDK 57 dependency graph | Dependencies | Regenerate with `yarn install`; never hand-merge |
| `.gitignore`, `.ignore.eslint` | Generated ignore entries for `.harmony.ts` build output | `yarn updateIgnored` | Conflict → rerun `yarn updateIgnored`, never hand-merge |
| `packages/app-mobile/package.json` | expo-harmony deps/scripts, postinstall patch chain, `expo run:android` | SDK 57 build | Never while the fork ships |
| `packages/app-mobile/app.json` | Joplite name, `outOfTreePlatforms`, expo-harmony plugins, Harmony permissions | CNG input | Never while the fork ships |
| `packages/app-mobile/metro.config.js` | **High risk.** Harmony resolver, Expo "support package" workaround, `@dr.pogodin/react-native-fs` → `@react-native-ohos/react-native-fs` redirect | RNOH + Expo out-of-tree platform | `@expo-harmony/metro-config` learns the support package and the fs port is complete |
| `packages/app-mobile/babel.config.js` | Disables babel runtime for Metro `script` sources | ArkWeb prelude has no `require` | Joplin adopts `babel-preset-expo` or Expo stops injecting the prelude |
| `packages/app-mobile/tsconfig.json` | Excludes `harmony/`, `oh_modules` | Generated native project | Never |
| `packages/app-mobile/.gitignore` | Ignores `harmony/`, `.expo/`, `.hvigor/`, host linker shim | Build state | Never |
| `packages/app-mobile/root.tsx` | Imports `./utils/netinfo` instead of the community package | Platform boundary | RNOH port can be aliased in Metro config instead |
| `packages/app-mobile/setupQuickActions.ts` | **Redundant.** `isHarmony()` guard + lazy require | Superseded by `setupQuickActions.harmony.ts` | Revert this file to upstream; the `.harmony.ts` override wins resolution |
| `components/screens/ConfigScreen/ConfigScreen.tsx` | Privacy link resolves through `utils/privacyPolicy` | AGC hosted privacy statement | Never while using AGC privacy hosting |
| `components/screens/ConfigScreen/NoteExportSection/NoteExportButton.tsx` | **Upstream candidate.** Deletes a stale `.jex` before exporting | Export refuses to overwrite | Accepted upstream, or replaced by a writer fix |
| `components/screens/Note/Note.tsx` | Platform-neutral permission constant; geolocation via `checkPermissions` wrapper | RNOH lacks `PermissionsAndroid` | `checkPermissions` keeps Android parity without call-site changes |
| `components/screens/Note/commands/attachFile.ts` | Attach-photo action on Harmony via `pickImageFile` | image-picker has no RNOH port | RNOH port of react-native-image-picker |
| `components/voiceTyping/AudioRecordingBanner.tsx` | Recording extension from `recordingOptions.extension` | expo-audio Harmony output differs | expo-audio Harmony behaves like iOS/Android |
| `components/SideMenu.tsx` | **High risk.** Removes the `perspective` transform | RNOH renders the 3D perspective as a diagonal sweep | RNOH fixes 3D transforms |
| `contentScripts/markdownEditorBundle/useWebViewSetup.ts` | **Upstream candidate.** Queues editor commands until `onEditorAdded` | ArkWeb is slower than Android/iOS WebView | Accepted upstream |
| `utils/buildStartupTasks.ts` | **High risk.** Lazy RSA/whisper requires, platform version info, Harmony seed task, missing-default-folder fix | RNOH has no quick-crypto/rsa-native/whisper | Ports land upstream; the folder fix is a standalone upstream candidate |
| `utils/checkPermissions.ts` | **High risk.** Harmony permission names via `react-native-permissions`; exports `GRANTED`/`DENIED`/`NEVER_ASK_AGAIN` | No `PermissionsAndroid` on RNOH | `react-native-permissions` types the Harmony names, then keep only the mapping |
| `utils/database-driver-react-native.ts` | Document directory on Harmony | No SystemInformationPackage | RNOH SystemInformation port |
| `utils/fs-driver/fs-driver-rn.ts` | **High risk.** Lazy `rn-fetch-blob`, `Buffer` import, Harmony branches | No rn-fetch-blob/quick-crypto on RNOH | RNOH ports land |
| `utils/getPackageInfo.ts` | Reads version info through `utils/rnVersionInfo` | No react-native-version-info on RNOH | RNOH port |
| `utils/getVersionInfoText.ts` | HarmonyOS version line | Diagnostics | RNOH port |
| `utils/shareFile.ts` | App file URI (`file://<bundle>/<path>`) on Harmony | Bare sandbox path is rejected by the share sheet | RNOH share accepts sandbox paths |
| `utils/shim-init-react/index.ts` | **High risk.** Harmony fetch/WebDAV/fs init, lazy native modules | RNOH module surface | Ports land |
| `utils/shim-init-react/shimInitShared.ts` | `mobilePlatform()` maps `harmony`/`ohos` | `MobilePlatform` gains `Harmony` | Never (platform enum is shared) |
| `packages/lib/shim.ts` | Adds `MobilePlatform.Harmony` | Platform enum | Never (or upstream accepts the enum member) |
| `packages/lib/models/utils/getCollator.ts` | Intl fallback using `localeCompare` | Hermes on RNOH ships without Intl | Hermes enables Intl |
| `packages/lib/versionInfo.ts` | Uses `getCollator()` for the plugin list | Same Intl gap | Same |
| `packages/lib/components/EncryptionConfigScreen/utils.ts` | **Upstream candidate.** Ignores empty master-password save | Generic unhandled rejection | Accepted upstream, then remove |
| `packages/lib/welcomeAssets.js` | Generated from `readme/welcome/5_privacy.md` | Privacy disclosure | Regenerate with `yarn build-welcome`; never hand-edit |
| `readme/privacy.md`, `readme/welcome/5_privacy.md` | HarmonyOS location disclosure | AGC review requirement | Never (store compliance) |

## 3. Generated files

Never resolve a conflict in these by hand; regenerate them:

| File | Command |
| --- | --- |
| `.gitignore`, `.ignore.eslint` | `yarn updateIgnored` |
| `packages/lib/welcomeAssets.js` | `yarn build-welcome` |
| `yarn.lock` | `yarn install` |
| `packages/app-mobile/app.json` | Hand-merged: it is the CNG input, then `expo-harmony prebuild --check` |
| `harmony/` (untracked) | `expo-harmony prebuild --no-clean`, never a clean prebuild |

## 4. Version anchors

`scripts/check-harmony-port-versions.mjs` (postinstall) fails the install when a
pinned port version moves, because the carried patches assume specific
versions:

- `@expo-harmony/expo-modules-core`, `expo-audio`, `expo-sqlite`: the HAR
  patches match exact sources / prebuilt libraries.
- `@react-native-ohos/react-native-fs`: Metro redirects `@dr.pogodin/react-native-fs`
  to this fork; the API surface must stay compatible.
- `@react-native-oh/react-native-harmony`: the `.yarn/patches` filenames and
  resolutions pin this version.

When bumping one on purpose, update the expectation in the script in the same
commit and re-run `yarn harmony:verify` + the relevant device tests.

`patch-expo-sqlite.mjs` additionally refuses to install its prebuilt HAR against
an unexpected expo-sqlite version. The other patch scripts fail on a missing
needle, so a changed HAR cannot silently keep the old behaviour.

## 5. Upstream candidates

General fixes that only happen to be found on HarmonyOS; send them upstream and
delete the local change afterwards:

- `EncryptionConfigScreen/utils.ts` — empty master password.
- `NoteExportButton.tsx` — stale export file.
- `useWebViewSetup.ts` — editor command queue.
- `buildStartupTasks.ts` — startup without a default folder.

## 6. Rebase checklist

1. `git fetch origin && git rebase origin/dev` (enable `git rerere` once).
2. Conflicts are expected only in `.gitignore`, `.ignore.eslint`,
   `packages/app-mobile/package.json` and `yarn.lock`.
   - ignore files: `yarn updateIgnored`, then `git add`.
   - `yarn.lock`: `yarn install` after the `package.json` merge.
3. Walk section 2 and confirm each insertion point still exists in the merged
   file (upstream may have moved or removed it silently).
4. `yarn harmony:verify`, then `yarn harmony:smoke` on a device.
5. Bump `harmony-compat.md` and, if a port version changed, section 4 here.

## Appendix: history layout

The fork keeps eight semantic commits on top of upstream `dev` so that a rebase
or a cherry-pick touches one topic at a time:

| Commit | Scope |
| --- | --- |
| `HarmonyOS POC: run Joplin on RNOH` | Metro/Babel/CNG config, native shims, safe area, first device startup fixes |
| `HarmonyOS POC: fonts, WebView, back gesture and JEX import/export` | Fonts, lazy ArkWeb, BackHandler, share/document picker |
| `HarmonyOS POC: E2EE, uploads and WebDAV` | Crypto/RSA backend, XHR uploads, WebDAV methods, geolocation permissions |
| `HarmonyOS: upgrade to Expo SDK 57 / RN 0.86.3 / RNOH 0.86.1` | SDK upgrade, release signing, editor queue, clipboard port |
| `HarmonyOS: compatibility matrix, verify/smoke tooling and ported modules` | Compat docs, prebuild anchors, verify/smoke, scaffold merge, ports |
| `HarmonyOS: sync upstream 3.8, stabilise native builds, add functional test` | Upstream sync, codegen stability, import overwrite, functional test |
| `HarmonyOS: rebrand to Joplite and add release signing setup` | Rebrand, layered icon, signing |
| `HarmonyOS: fix store-review findings and harden the Harmony ports` | AGC review fixes, recording/JEX fixes, HAR patches |
