# `@expo-harmony/expo-audio` patches

Both fixes are applied to the port's `library.har` by
`scripts/patch-expo-audio.mjs`, which runs from `postinstall`. The HAR ships
ArkTS sources that hvigor compiles, so no native rebuild of the port is
required.

## Applying the patches in a build

The script rewrites the HAR in `node_modules`, but hvigor compiles the copy
`ohpm` extracted into `harmony/oh_modules/.ohpm/.../expo-audio/`. Anything that
re-runs `hvigorw assembleHap` on an existing workspace after patching must
refresh that copy first, otherwise the build silently keeps the stale version:

```bash
cd packages/app-mobile/harmony
source ../scripts/harmony-env.sh
ohpm install
```

`expo-harmony prebuild` / `run` performs this extraction as part of its normal
flow, so a fresh `yarn install` followed by an `expo-harmony build` (or
`harmony:smoke --build`) picks the patches up without extra steps. Only a
workspace that was already prebuilt and then patched by hand needs the manual
`ohpm install` above. If the package registry is unreachable (it may fail on
unrelated `@react-native-ohos/*` dependencies), refresh just the extracted
expo-audio copy by unpacking the patched HAR into that `expo-audio` directory.

Do not delete `harmony/oh_modules` (or run a clean `prebuild`) just to pick up a
HAR change: `oh_modules` cannot always be reinstalled offline and the app's
other native modules live there. Refresh only the affected package instead.

## 1. Recording start — AVRecorder mute-on-interrupt

`@expo-harmony/expo-audio` calls `AVRecorder.setWillMuteWhenInterrupted(true)`
unconditionally after `prepare()` on API >= 20 and lets any rejection abort
`prepareToRecordAsync()`:

```
ERR_AUDIO_RECORDER_PREPARE
The operate SetWillMuteWhenInterrupted failed due to not permit in current state.
```

HarmonyOS rejects that call on the tested devices/emulators (API 24/26), so
recording never started. The UI surfaced the failure as `Recording error: ...`
as soon as the user tapped "Start recording".

Muting when interrupted is optional, so the fix wraps the call in `try/catch`
and leaves the recording prepared:

```ts
if (deviceInfo.sdkApiVersion >= 20) {
  try {
    await recorder.setWillMuteWhenInterrupted(true);
  } catch (_) {}
}
```

## 2. Recording stop — keep the file when `stop()` fails

When `AVRecorder.stop()` fails (e.g. `IO error happened due to Stop.` because the
capture source died), the port deletes the captured file, clears `uri`, and
throws `ERR_AUDIO_RECORDING_STOP`. The UI turns that into `Save error: ...` and
the take is lost.

Android (`AudioRecorder.kt` `stopRecording()`) and iOS (`AudioRecorder.swift`)
instead keep the file and resolve normally, reporting the failure only through
the `recordingStatusUpdate` event (`hasError` is set, the event `url` is null),
while the `uri` property still returns the file path. The fix matches them:

```ts
// Joplin: stop() failure keeps the recording, matching Android/iOS: report the failure
// through the status event only, and keep the captured file
// available through `uri` so the caller can still save it.
const discardedPath = !hasRecording ? this.outputPath : null;
if (discardedPath !== null) this.outputPath = null;
await this.releaseRecorder();
if (discardedPath !== null) deleteFile(discardedPath);

if (hasRecording || failure !== null) this.emitResult(failure);
```

The file is now only discarded when nothing was ever recorded. A salvaged take
may be incomplete — a failed `AVRecorder.stop()` can leave the MP4 index
unwritten — which is the same tradeoff Android and iOS make.

## Removal condition

Remove the script, this directory and the `postinstall` step once
`@expo-harmony/expo-audio` tolerates `setWillMuteWhenInterrupted()` failures and
keeps recordings on a failed `stop()`, upstream.
