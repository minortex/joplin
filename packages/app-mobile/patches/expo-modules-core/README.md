# `@expo-harmony/expo-modules-core` — async SharedObject rejection fix

Applied to the port's `expo_modules_core.har` by
`scripts/patch-expo-modules-core.mjs`, which runs from `postinstall`. The HAR
ships the C++ sources that hvigor compiles into
`libexpo_harmony__expo_modules_core.so`, so no prebuilt library is replaced.

## Why

The AGC store review of 3.8.0 (submitted 2026-12-08, report 2026-12-09) approved
the app but reported one warning: a `CppCrash` in `RNOH_JS`. The fault log shows
`SIGTRAP` (a breakpoint trap) with `LastFatalMessage: This is an unexpected memory usage
behavior.may double free`, raised by the musl allocator from `je_free` inside
`libexpo_harmony__expo_modules_core.so` (build id
`09da5377c0dee26ce522e7ff2b9ebaba99a09183`).

Trigger: the reviewer pressed the Stop button of a voice recording. 3 ms
earlier the ArkTS side logged `AVRecorderNapi: Js Stop`, i.e. JS called
`AudioRecorder.stop()`, an async SharedObject method wrapped by
`expo::harmony::Promise::create`. The stack is:

```
je_free
operator delete
defineSharedFunction(...)::$_16 setup lambda   # exception cleanup
expo::harmony::Promise::create                 # new Promise(executor)
Hermes JS frames
```

`ArkTSTypedBridge::callAsync()` builds the platform Promise with
`react::createPromiseAsJSIValue()`. When the Expo runtime cannot be resolved
(`RuntimeInstaller::installedContext()` returns null, or
`retainLongLivedObject()` rejects because teardown started), the lambda throws a
C++ `CodedError` from *inside* the JavaScript Promise executor. That exception
unwinds through the Hermes frames of `new Promise()` — unsupported by the JS
engine — and the outer `defineSharedFunction` catch block then rethrows a
contextual `CodedError`, destroying the setup frame's JSI values on the way out.
The release build dies in that cleanup with a heap double free.

## What it changes

1. `ArkTSTypedBridge.cpp` — when the runtime is unavailable, reject the pending
   React Native promise and return instead of throwing across the engine. A
   failed `retainLongLivedObject()` is handled the same way.
2. `ModulesHostObject.cpp` — in the async SharedObject catch block, reject the
   expo Promise directly instead of re-throwing. The JavaScript error is
   identical (`code`, `message`, `path`, `origin`, `nativeStack`), but the
   frame holding the JSI values is no longer unwound.

Both changes only affect error paths; a successful `stop()`/`play()` call is
unchanged.

## Verification status

- The patch is applied and remains byte-identical on a second `postinstall`.
- A full rebuild is required before it takes effect (see below).
- The crash was seen once by the reviewer; we have not yet reproduced it on a
  device, so this patch is a targeted hardening, not a confirmed fix. Reproduce
  with: start a voice recording, let it run, then tap Stop and watch
  `hdc shell hilog` for the musl signal handler (`DfxSignalHandler`). If the crash still
  occurs, capture the new crash log and reopen the analysis.

## Applying the patches in a build

The script rewrites the HAR in `node_modules`, but hvigor compiles the copy
`ohpm` extracted into `harmony/oh_modules/.ohpm/.../expo-modules-core/`.
Anything that re-runs `hvigorw assembleHap` on an existing workspace after
patching must refresh that copy first, otherwise the build silently keeps the
stale sources:

```bash
cd packages/app-mobile/harmony
source ../scripts/harmony-env.sh
ohpm install
```

`expo-harmony prebuild` / `run` performs this extraction as part of its normal
flow, so a fresh `yarn install` followed by an `expo-harmony build` (or
`harmony:smoke --build`) picks the patches up without extra steps. Only a
workspace that was already prebuilt and then patched by hand needs the manual
`ohpm install` above.

Do not delete `harmony/oh_modules` (or run a clean `prebuild`) just to pick up a
HAR change: `oh_modules` cannot always be reinstalled offline and the app's
other native modules live there. Refresh only the affected package instead.

## Removal condition

Remove the script, this directory and the `postinstall` step once
`@expo-harmony/expo-modules-core` settles failed async SharedObject calls
without throwing C++ exceptions through the JavaScript engine upstream.
