# expo-sqlite patch — FTS3 `close()` double-free (HarmonyOS)

Patched prebuilt `library.har` for `@expo-harmony/expo-sqlite@57.0.4-harmony.1`.

## Symptom
Cloud test (`libexpo_sqlite.so`, real device, arm64) crashed with
`SIGTRAP / "This is an unexpected memory usage behavior.may double free"` in
`je_free`, shortly after the app left the foreground (DB being released).

Named native stack (via symbol build + fingerprint match):

```
invoke → perform → execute → close(Connection&, bool)
  → sqlite3_close → sqlite3VtabDisconnect
  → fts3DisconnectMethod (virtual xDisconnect)
  → sqlite3_finalize → sqlite3VdbeDelete → sqlite3DbNNFreeNN → free   (double free)
```

## Root cause
`SQLiteBackend.h::close(finalize=true)` force-finalized every open statement
(`while (exsqlite3_next_stmt(db.db,nullptr)) exsqlite3_finalize(...)`) and then
called `sqlite3_close`. Joplin's DB has FTS3 virtual tables; that loop finalized
FTS3's internal/shadow statements, and then `sqlite3_close → xDisconnect →
fts3DisconnectMethod` finalized them a **second** time → double free of the VDBE.

## Fix
Only `close()` changed: for `finalize == true` it no longer force-finalizes
statements; it hands teardown to `exsqlite3_close_v2` (deferred/zombie close) so
SQLite runs `xDisconnect` exactly once. The `finalize == false` branch is
unchanged. No other source touched.

Source diff (in `harmony/library/src/main/cpp/SQLiteBackend.h`):

```cpp
void close(Connection &db, bool finalize) {
  if (finalize) {
    db.statements.clear();
    /* delete sessions */
    auto *handle = db.db; db.db = nullptr;
    if (db.eventSink) { db.eventSink->stop(napi_tsfn_release); db.eventSink.reset(); }
    if (handle) db.check(exsqlite3_close_v2(handle));
    return;
  }
  /* finalize == false: original strict close (unchanged) */
}
```

## How it is applied
The upstream module ships the native lib **prebuilt** in `library.har`
(`libs/<abi>/libexpo_sqlite.so`, no `.cpp`), so editing `.cpp` has no effect.
Instead `postinstall` runs `scripts/patch-expo-sqlite.mjs`, which copies this
`library.har` over `node_modules/@expo-harmony/expo-sqlite/harmony/library.har`.
`oh-package-lock.json5` resolves that har locally (`registryType: local`), so the
next `expo-harmony build` packages the patched `.so` (arm64 + x86_64).

Verified: after replacing the har and rebuilding, the packaged
`libexpo_sqlite.so` BuildID is `cb4b7172…` (arm64) / `4894d1c7…` (x86_64), and the
exported/imported symbol set matches the original (drop-in ABI compatible).

## Revert (when upstream fixes it)
Delete `patches/expo-sqlite/`, `scripts/patch-expo-sqlite.mjs`, and remove the
`&& node ./scripts/patch-expo-sqlite.mjs` part of the `postinstall` script in
`package.json`. Then `yarn install` to restore the pristine har.
