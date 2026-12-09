# `@react-native-ohos/react-native-fs` — binary-safe writes

## Why

The HarmonyOS port decoded the base64 write payload and then called
`.toString('utf8')` before writing:

```ts
let result = buffer.from(contentStr, this.BASE64).toString(this.UTF8);
fs.write(file.fd, result, ...)
```

Every byte sequence that is not valid UTF-8 — tar headers whose multi-byte
boundaries split a character, images, archives — is replaced with `U+FFFD`.
JEX export appends the tar stream through `RNFS.appendFile(..., 'base64')`, so
a library containing non-ASCII notes produced a corrupt `.jex`. Importing that
file then failed with:

```
Could not decompress "...": Invalid tar header. Maybe the tar is corrupted...
```

(the same message the AppGallery reviewer saw).

The export path is the root cause: an externally produced JEX imports fine. The
patch makes `appendFile()` and `write()` write the decoded bytes as-is.

## Where

`scripts/patch-react-native-fs.mjs` (run from `postinstall`) opens
`node_modules/@react-native-ohos/react-native-fs/harmony/fs.har` and rewrites
`package/src/main/ets/FsTurboModule.ts`.

The HAR ships ArkTS sources that hvigor compiles, so no native rebuild of the
port is required.

## Removal condition

Remove the script, this directory and the `postinstall` step once
`@react-native-ohos/react-native-fs` writes base64 payloads without the UTF-8
conversion.
