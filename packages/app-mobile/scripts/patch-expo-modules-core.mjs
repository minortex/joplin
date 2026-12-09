#!/usr/bin/env node
// Patches @expo-harmony/expo-modules-core's HAR so a failed async SharedObject
// call rejects its Promise instead of throwing a C++ exception across the
// JavaScript engine.
//
// The store review caught a CppCrash (SIGTRAP) on the Stop button of a voice
// recording: letting go of the audio button runs `AudioRecorder.stop()`, which
// is an async SharedObject method. expo-modules-core wraps it in a JavaScript
// Promise; when the ArkTS side cannot be reached, the bridge throws a C++
// exception from inside that Promise executor
// (`ArkTSTypedBridge.cpp`, "Cannot retain an ArkTS Promise without an active
// Expo runtime"). Unwinding across the Hermes frames corrupts the bridge and
// the release build dies in a heap double free.
//
// Both patches keep the JS-visible behaviour (the Promise rejects with the same
// error) but stop the C++ exceptions from crossing the engine:
//
// 1. ArkTSTypedBridge: reject the pending React Native promise and return
//    instead of throwing from the JS Promise executor.
// 2. ModulesHostObject: settle the expo Promise in the shared-object catch
//    block instead of rethrowing, so the frame containing the JSI values is
//    not unwound through.
//
// See patches/expo-modules-core/README.md. Temporary until upstream fixes the
// bridge.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import tarStream from 'tar-stream';

const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(here, '..');
const harPath = path.join(appRoot, 'node_modules', '@expo-harmony', 'expo-modules-core', 'harmony', 'expo_modules_core.har');

const BRIDGE_FILE = 'package/src/main/cpp/modules/ArkTSTypedBridge.cpp';
const HOST_OBJECT_FILE = 'package/src/main/cpp/modules/ModulesHostObject.cpp';

const BRIDGE_MARKER = 'Joplin: reject instead of throwing across the JS engine';
const SETTLE_MARKER = 'Joplin: settle the shared-object Promise instead of rethrowing';

// Applied independently, each guarded by its own marker so the script stays
// idempotent against HARs that already carry a subset of the patches.
const PATCHES = [
	{
		file: BRIDGE_FILE,
		name: 'reject an unavailable runtime without throwing',
		marker: BRIDGE_MARKER,
		needle: [
			'          auto context = RuntimeInstaller::installedContext(setupRuntime);',
			'          if (!context) {',
			'            throw CodedError("ERR_RUNTIME_DESTROYED", "Cannot retain an ArkTS Promise without an active Expo runtime.");',
			'          }',
			'          context->retainLongLivedObject(promise);',
		].join('\n'),
		replacement: [
			`          // ${BRIDGE_MARKER}: a C++ exception thrown here unwinds through`,
			'          // the Hermes frames of `new Promise()` and corrupts the bridge, so',
			'          // reject the pending promise instead.',
			'          auto context = RuntimeInstaller::installedContext(setupRuntime);',
			'          if (!context) {',
			'            try {',
			'              promise->reject("ERR_RUNTIME_DESTROYED: cannot retain an ArkTS Promise without an active Expo runtime.");',
			'            } catch (...) {',
			'            }',
			'            promise->allowRelease();',
			'            return;',
			'          }',
			'          try {',
			'            context->retainLongLivedObject(promise);',
			'          } catch (const std::exception &error) {',
			'            try {',
			'              promise->reject(std::string("ERR_RUNTIME_DESTROYED: ") + error.what());',
			'            } catch (...) {',
			'            }',
			'            promise->allowRelease();',
			'            return;',
			'          }',
		].join('\n'),
	},
	{
		file: HOST_OBJECT_FILE,
		name: 'settle an async SharedObject rejection without rethrowing',
		marker: SETTLE_MARKER,
		needle: [
			'                    } catch (const CodedError &error) {',
			'                      auto stack = error.nativeStack();',
			'                      stack.insert(stack.begin(), path);',
			'                      throw CodedError(',
			'                          error.code(),',
			'                          error.what(),',
			'                          originForPath(path),',
			'                          error.cause(),',
			'                          std::move(stack));',
			'                    }',
		].join('\n'),
		replacement: [
			'                    } catch (const CodedError &error) {',
			`                      // ${SETTLE_MARKER}: rejecting here keeps the same`,
			'                      // JavaScript error but does not unwind this frame, whose',
			'                      // JSI values are destroyed on the way out.',
			'                      auto stack = error.nativeStack();',
			'                      stack.insert(stack.begin(), path);',
			'                      promise->reject(CodedError(',
			'                          error.code(),',
			'                          error.what(),',
			'                          originForPath(path),',
			'                          error.cause(),',
			'                          std::move(stack)));',
			'                    }',
		].join('\n'),
	},
];

if (!fs.existsSync(harPath)) {
	process.stdout.write('[patch-expo-modules-core] @expo-harmony/expo-modules-core not installed, skipping\n');
	process.exit(0);
}

const readHar = async (buffer) => {
	const extract = tarStream.extract();
	const entries = [];
	const finished = new Promise((resolve, reject) => {
		extract.on('entry', (header, stream, next) => {
			const chunks = [];
			stream.on('data', chunk => chunks.push(chunk));
			stream.on('end', () => {
				entries.push({ header, data: Buffer.concat(chunks) });
				next();
			});
		});
		extract.on('error', reject);
		extract.on('finish', resolve);
	});
	extract.end(buffer);
	await finished;
	return entries;
};

const writeHar = async (entries) => {
	const pack = tarStream.pack();
	const chunks = [];
	const finished = new Promise((resolve, reject) => {
		pack.on('data', chunk => chunks.push(chunk));
		pack.on('error', reject);
		pack.on('end', resolve);
	});
	for (const { header, data } of entries) {
		const entryHeader = { ...header, size: undefined };
		pack.entry(entryHeader, data);
	}
	pack.finalize();
	await finished;
	return zlib.gzipSync(Buffer.concat(chunks));
};

const entries = await readHar(zlib.gunzipSync(fs.readFileSync(harPath)));
const sources = new Map();
const sourceFor = (file) => {
	if (!sources.has(file)) {
		const target = entries.find(entry => entry.header.name === file);
		if (!target) {
			throw new Error(`[patch-expo-modules-core] ${file} not found in ${harPath}`);
		}
		sources.set(file, { target, source: target.data.toString('utf8') });
	}
	return sources.get(file);
};

let changed = false;
for (const patch of PATCHES) {
	const entry = sourceFor(patch.file);
	if (entry.source.includes(patch.marker)) {
		process.stdout.write(`[patch-expo-modules-core] ${patch.name}: already patched, skipping\n`);
		continue;
	}
	if (!entry.source.includes(patch.needle)) {
		throw new Error(`[patch-expo-modules-core] ${patch.name}: target not found in ${patch.file}. The expo-modules-core HAR changed; update patches/expo-modules-core or remove this patch.`);
	}
	entry.source = entry.source.replace(patch.needle, patch.replacement);
	changed = true;
	process.stdout.write(`[patch-expo-modules-core] ${patch.name}: patched\n`);
}

if (!changed) {
	process.stdout.write('[patch-expo-modules-core] already patched, skipping\n');
	process.exit(0);
}

for (const { target, source } of sources.values()) {
	target.data = Buffer.from(source, 'utf8');
}

const patched = await writeHar(entries);
const tmpPath = `${harPath}.tmp`;
fs.writeFileSync(tmpPath, patched);
fs.renameSync(tmpPath, harPath);
process.stdout.write('[patch-expo-modules-core] wrote patched expo_modules_core.har\n');
