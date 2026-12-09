#!/usr/bin/env node
// Patches @react-native-ohos/react-native-fs so appendFile()/write() are
// binary-safe.
//
// The port decodes the base64 payload and then calls `.toString('utf8')`
// before writing. Any byte sequence that isn't valid UTF-8 (tar headers around
// multi-byte boundaries, images, archives) is silently replaced with U+FFFD.
// JEX export appends the tar stream through RNFS.appendFile(), so a library
// with non-ASCII notes produced a corrupt .jex; importing it then failed with
// "Invalid tar header".
//
// The HAR ships ArkTS sources that hvigor compiles, so the fix is applied to the
// archive in node_modules after install.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import tarStream from 'tar-stream';

const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(here, '..');
const pkgDir = path.join(appRoot, 'node_modules', '@react-native-ohos', 'react-native-fs');
const harPath = path.join(pkgDir, 'harmony', 'fs.har');
const TARGET = 'package/src/main/ets/FsTurboModule.ts';
const MARKER = 'Joplin: write the decoded bytes as-is';

const APPEND_NEEDLE = `      // base64 decode 解码
      let result = buffer.from(contentStr, this.BASE64).toString(this.UTF8);
      // 读写创建 文件内容追加到末尾
      let file = fs.openSync(path, fs.OpenMode.WRITE_ONLY | fs.OpenMode.APPEND);
      fs.write(file.fd, result, (err: BusinessError, writeLen: number) => {`;
const APPEND_REPLACEMENT = `      // base64 decode 解码
      // ${MARKER} instead of decoding them as UTF-8, which corrupts
      // binary appends (tar/zip/image data) at multi-byte boundaries.
      let result = buffer.from(contentStr, this.BASE64);
      // 读写创建 文件内容追加到末尾
      let file = fs.openSync(path, fs.OpenMode.WRITE_ONLY | fs.OpenMode.APPEND);
      fs.write(file.fd, result.buffer, (err: BusinessError, writeLen: number) => {`;

const WRITE_NEEDLE = '    let result = buffer.from(contents, this.BASE64).toString(this.UTF8);';
const WRITE_REPLACEMENT = `    // ${MARKER} (see appendFile above).
    let result = buffer.from(contents, this.BASE64);`;
const WRITE_OPTION_NEEDLE = '      fs.write(file.fd, result, writeOption, (err: BusinessError, writeLen: number) => {';
const WRITE_OPTION_REPLACEMENT = '      fs.write(file.fd, result.buffer, writeOption, (err: BusinessError, writeLen: number) => {';

if (!fs.existsSync(harPath)) {
	process.stdout.write('[patch-react-native-fs] @react-native-ohos/react-native-fs not installed, skipping\n');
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
		pack.entry({ ...header, size: undefined }, data);
	}
	pack.finalize();
	await finished;
	return zlib.gzipSync(Buffer.concat(chunks));
};

const entries = await readHar(zlib.gunzipSync(fs.readFileSync(harPath)));
const target = entries.find(entry => entry.header.name === TARGET);
if (!target) {
	throw new Error(`[patch-react-native-fs] ${TARGET} not found in ${harPath}`);
}

const source = target.data.toString('utf8');
if (source.includes(MARKER)) {
	process.stdout.write('[patch-react-native-fs] already patched, skipping\n');
	process.exit(0);
}
for (const needle of [APPEND_NEEDLE, WRITE_NEEDLE, WRITE_OPTION_NEEDLE]) {
	if (!source.includes(needle)) {
		throw new Error(`[patch-react-native-fs] expected source not found:\n${needle}\nThe react-native-fs HAR changed; update scripts/patch-react-native-fs.mjs.`);
	}
}

let patched = source.replace(APPEND_NEEDLE, APPEND_REPLACEMENT);
patched = patched.replace(WRITE_NEEDLE, WRITE_REPLACEMENT);
patched = patched.replace(WRITE_OPTION_NEEDLE, WRITE_OPTION_REPLACEMENT);
target.data = Buffer.from(patched, 'utf8');

const har = await writeHar(entries);
const tmpPath = `${harPath}.tmp`;
fs.writeFileSync(tmpPath, har);
fs.renameSync(tmpPath, harPath);
process.stdout.write('[patch-react-native-fs] made appendFile()/write() binary-safe\n');
