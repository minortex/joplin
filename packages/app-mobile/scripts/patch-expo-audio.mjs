#!/usr/bin/env node
// Patches @expo-harmony/expo-audio's HAR:
//
// 1. Recording start: on API >= 20 the port calls
//    setWillMuteWhenInterrupted(true) and lets its rejection abort
//    prepareToRecordAsync() (ERR_AUDIO_RECORDER_PREPARE: "The operate
//    SetWillMuteWhenInterrupted failed due to not permit in current state").
//    Muting on interruption is optional, so the call must not fail recording.
//
// 2. Recording stop: the port deletes the captured file and rejects when
//    AVRecorder.stop() fails (ERR_AUDIO_RECORDING_STOP, e.g. "IO error
//    happened due to Stop." when the audio source dies). Android and iOS keep
//    the file and resolve normally, reporting the error only through the status
//    event. Match them so a transient stop failure does not discard the takes.
//
// The HAR ships ArkTS sources that hvigor compiles, so the fix is applied to
// the archive in node_modules after install. See patches/expo-audio/README.md.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import tarStream from 'tar-stream';

const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(here, '..');
const pkgDir = path.join(appRoot, 'node_modules', '@expo-harmony', 'expo-audio');
const harPath = path.join(pkgDir, 'harmony', 'library.har');
const TARGET = 'package/src/main/ets/ExpoAudioPackage.ets';

const MUTE_MARKER = 'Joplin: setWillMuteWhenInterrupted() is optional';
const STOP_MARKER = 'Joplin: stop() failure keeps the recording';

// Applied independently, each guarded by its own marker so the script stays
// idempotent against HARs that already carry a subset of the patches.
const PATCHES = [
	{
		name: 'setWillMuteWhenInterrupted() failure handling',
		needle: 'if (deviceInfo.sdkApiVersion >= 20) await recorder.setWillMuteWhenInterrupted(true);',
		marker: MUTE_MARKER,
		replacement: [
			'if (deviceInfo.sdkApiVersion >= 20) {',
			`        // ${MUTE_MARKER}: ignore failures instead of`,
			'        // aborting prepareToRecordAsync() on devices that reject the call.',
			'        try {',
			'          await recorder.setWillMuteWhenInterrupted(true);',
			'        } catch (_) {}',
			'      }',
		].join('\n'),
	},
	{
		name: 'stop() failure keeps the recording',
		needle: [
			'    const discardedPath = !hasRecording || failure !== null ? this.outputPath : null;',
			'    if (discardedPath !== null) this.outputPath = null;',
			'    await this.releaseRecorder();',
			'    if (discardedPath !== null) deleteFile(discardedPath);',
			'',
			'    if (hasRecording || failure !== null) this.emitResult(failure);',
			'    if (failure !== null) throw new ExpoAudioError(\'ERR_AUDIO_RECORDING_STOP\', failure);',
		].join('\n'),
		marker: STOP_MARKER,
		replacement: [
			`    // ${STOP_MARKER}, matching Android/iOS: report the failure`,
			'    // through the status event only, and keep the captured file',
			'    // available through `uri` so the caller can still save it.',
			'    const discardedPath = !hasRecording ? this.outputPath : null;',
			'    if (discardedPath !== null) this.outputPath = null;',
			'    await this.releaseRecorder();',
			'    if (discardedPath !== null) deleteFile(discardedPath);',
			'',
			'    if (hasRecording || failure !== null) this.emitResult(failure);',
		].join('\n'),
	},
];

if (!fs.existsSync(harPath)) {
	process.stdout.write('[patch-expo-audio] @expo-harmony/expo-audio not installed, skipping\n');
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
const target = entries.find(entry => entry.header.name === TARGET);
if (!target) {
	throw new Error(`[patch-expo-audio] ${TARGET} not found in ${harPath}`);
}

let source = target.data.toString('utf8');
let changed = false;
for (const patch of PATCHES) {
	if (source.includes(patch.marker)) {
		process.stdout.write(`[patch-expo-audio] ${patch.name}: already patched, skipping\n`);
		continue;
	}
	if (!source.includes(patch.needle)) {
		throw new Error(`[patch-expo-audio] ${patch.name}: target not found. The expo-audio HAR changed; update patches/expo-audio or remove this patch.`);
	}
	source = source.replace(patch.needle, patch.replacement);
	changed = true;
	process.stdout.write(`[patch-expo-audio] ${patch.name}: patched\n`);
}

if (!changed) {
	process.stdout.write('[patch-expo-audio] already patched, skipping\n');
	process.exit(0);
}

target.data = Buffer.from(source, 'utf8');

const patched = await writeHar(entries);
const tmpPath = `${harPath}.tmp`;
fs.writeFileSync(tmpPath, patched);
fs.renameSync(tmpPath, harPath);
process.stdout.write('[patch-expo-audio] wrote patched library.har\n');
