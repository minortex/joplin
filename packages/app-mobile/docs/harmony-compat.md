# HarmonyOS compatibility matrix

Tracks the versions that must move together, the patches we carry, and the
native surface we still own. Update this file in the same PR as any upgrade.
Per-file changes against upstream, with their removal conditions, are listed in
`harmony-fork-changes.md`.

## Policy

- **Upgrade as one unit.** `expo-harmony`, RNOH and the `@expo-harmony/*`
  packages are validated together. Do not bump one without the others.
- **Never downgrade an app dependency to match a port.** A port whose baseline is
  lower than the app dependency stays unused; keep the JS shim behind a platform
  file instead (`*.harmony.ts`). This rules out migrations such as
  `netinfo 12 → 11` or `get-random-values 2 → 1`.
- **Port baseline must be ≥ the app baseline.** Verify the port's documented
  baseline before switching, not just its npm version.
- **Every carried patch needs an upstream issue and a removal condition.** A
  patch without both is a bug in this file.
- **Keep the owned native surface as small as possible.** Only
  `JoplinWebDav` (custom HTTP methods), `JoplinFileOpener` (system file viewer),
  `RNGetRandomValues` (the public port is insecure) and the build scaffold are
  expected to remain self-owned long term.

## Version matrix

As of 2026-12-04 (`harmony-poc`, merged upstream `dev`).

| Component | Version | Source | Notes |
| --- | --- | --- | --- |
| Expo SDK | `57.0.31` (patched) | `.yarn/patches/expo-npm-57.0.23-*.patch` | Matches the `dev` baseline |
| expo-harmony CLI | `57.0.31-harmony.1` | npm | |
| expo-harmony runtime | `@expo-harmony/expo@57.0.30-harmony.1` | npm | SDK 57 line, RNOH 0.86 |
| expo-modules-core | `57.0.23-harmony.1` | npm | Upstream `expo-modules-core@57.0.24` also installed |
| React Native | `0.86.3` | npm | `react@19.2.3`, `react-harmony@npm:react@19.2.3` |
| RNOH | `0.86.1` | npm + `.yarn/patches/@react-native-oh-react-native-harmony-npm-0.86.1-*.patch` | See patches below |
| RNOH CLI | `0.86.1` | npm | |
| hermes-compiler | `250829098.0.17` | npm | Must match RNOH's engine |
| Metro | `0.84.3` | npm | `@expo/metro-config@57.0.13` |
| react-native-nitro-modules | `0.37.1` | npm | Required by `react-native-quick-crypto`; Harmony crypto not migrated yet |

## Carried patches

| Package | Patch | Why | Upstream / removal |
| --- | --- | --- | --- |
| `@react-native-oh/react-native-harmony@0.86.1` | `unstable_batchedUpdates` becomes the upstream no-op | React 19 removed the renderer export; RNOH's index re-exported `undefined`, so react-redux 8 threw on every store notification | Remove when RNOH's `index.js` matches upstream RN's no-op or the renderer exports it again. File an issue in `ohos_react_native` and link it here. |

## Community ports and Expo modules

| Package | Version | Baseline | Status |
| --- | --- | --- | --- |
| `@expo-harmony/expo-document-picker` | `57.0.3-harmony.1` | `expo-document-picker@57.0.3` | In use; `pickDocument.harmony.ts` |
| `@expo-harmony/expo-print` | `57.0.2-harmony.1` | `expo-print@57.0.2` | In use; note sharing/printing (upstream 3.8) |
| `@react-native-ohos/clipboard` | `1.17.0` | `@react-native-clipboard/clipboard@1.16.3` | In use; copy/paste verified |
| `@react-native-ohos/react-native-safe-area-context` | `5.6.4` | upstream 5.x | In use |
| `@react-native-ohos/react-native-svg` | `15.13.0` | upstream 15.x | In use |
| `@react-native-ohos/react-native-webview` | `13.16.4` | upstream 13.x | In use |
| `@react-native-ohos/react-native-fs` | `2.20.2-beta.2` | upstream 2.20.x | In use |
| `@react-native-ohos/react-native-device-info` | `14.0.7` | upstream 14.x | In use |
| `@react-native-ohos/react-native-localize` | `3.6.3` | upstream 3.x | In use |
| `@react-native-ohos/react-native-share` | `12.1.3` | upstream 12.x | In use |
| `@react-native-ohos/react-native-worklets` | `1.1.0-beta.1` | upstream 0.11.4 | In use |
| `@react-native-ohos/geolocation` | `3.5.0` | `@react-native-community/geolocation@3.4.0` | In use; autolinking override |
| `@react-native-ohos/netinfo` | `12.0.0` | `@react-native-community/netinfo@12.0.1` | In use via `utils/netinfo.harmony.ts`; tarball omits `lib/`, so it loads `src/` |
| `@react-native-oh-tpl/react-native-permissions` | `4.1.2-0.1.7` | upstream 4.1.2 | In use; `checkPermissions.ts` |
| `@react-native-oh-tpl/react-native-get-random-values` | `1.11.0-0.0.1` | upstream 1.11.0 | Not adopted: the HAR implements `getRandomBase64` with `Math.random()` |
| `@react-native-oh-tpl/react-native-document-picker` | `9.2.0-0.0.2` | old picker API | Prefer `expo-document-picker` (in use) |
| `@hxa-rn/react-native-quick-crypto` | `1.1.4` | `react-native-quick-crypto@1.1.4` | Blocked: bundles an `aarch64`-only OpenSSL and its CMake expects the RNOH 0.77 `include/` header layout; the x86_64 emulator cannot link it |

## Owned native modules

| Module | Stock JS package | Replacement target |
| --- | --- | --- |
| `RNGetRandomValues` | `react-native-get-random-values` | None: the published port uses `Math.random()` |
| `JoplinCrypto` | `@joplin/lib` E2EE `Crypto` | `@hxa-rn/react-native-quick-crypto` (blocked, see ports table) |
| `JoplinRsa` | `@joplin/lib` E2EE RSA | `@hxa-rn/react-native-quick-crypto` (blocked, see ports table) |
| `JoplinWebDav` | `harmonyHttpRequest` shim | None: RNOH rejects `PROPFIND`/`MKCOL`/`MOVE` |
| `JoplinFileOpener` | `react-native-file-viewer` | None: the port has no HarmonyOS implementation; opens via `ohos.want.action.viewData` |

## Build scaffold (stays self-owned)

| Plugin | Reason |
| --- | --- |
| `withJoplinHarmonyScaffold` | Back press forwarding, ArkWeb lazy init, icon fonts, permission `$string:` reasons, signing-profile cleanup |

## Verification scripts

- `yarn harmony:verify` — no device needed: CNG drift (`prebuild --check`),
  TypeScript, then an incremental HAP build. It never runs a full prebuild; on
  drift it prints the `prebuild --no-clean` command instead of dropping the
  native cache.
- `yarn harmony:smoke` — needs a device: signs and installs the HAP, starts
  Metro if it is not already listening, launches the app and fails on known
  startup errors (`Couldn't find Turbo Module`, `No such property`, render
  errors, uncaught rejections). The log slice is written to `harmony/smoke.log`.

Useful flags: `--skip-build`, `--variant`, `--device`, `--build`, `--timeout`,
`--keep-metro`.

## Upgrade checklist

1. Bump `expo-harmony`, RNOH and `@expo-harmony/*` together; run `yarn install`.
2. `yarn harmony:verify` (CNG drift, `tsc`, incremental HAP build).
3. Remove patches whose removal condition is met; update the table above.
4. Re-check every port against its baseline before enabling it.
5. `yarn harmony:smoke` for launch and module registration, then run the crypto
   vectors and one WebDAV round-trip.
6. Update this file in the same commit.
