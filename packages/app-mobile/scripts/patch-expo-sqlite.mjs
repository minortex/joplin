#!/usr/bin/env node
// Copies the patched @expo-harmony/expo-sqlite har into node_modules after
// install. The har carries a prebuilt libexpo_sqlite.so (arm64 + x86_64) with
// the FTS3 close() double-free fix. See patches/expo-sqlite/README.md.
//
// TODO: once upstream @expo-harmony/expo-sqlite ships the fix
//       (close() -> sqlite3_close_v2), delete this script, the
//       patches/expo-sqlite/ directory, and the postinstall step in package.json.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(here, '..');
const src = path.join(appRoot, 'patches', 'expo-sqlite', 'library.har');
const pkgDir = path.join(appRoot, 'node_modules', '@expo-harmony', 'expo-sqlite');
const dst = path.join(pkgDir, 'harmony', 'library.har');
const EXPECTED_VERSION = '57.0.4-harmony.1';

if (!fs.existsSync(src)) {
	process.stdout.write('[patch-expo-sqlite] no patched har found, skipping' + '\n');
	process.exit(0);
}
if (!fs.existsSync(pkgDir)) {
	process.stdout.write('[patch-expo-sqlite] @expo-harmony/expo-sqlite not installed, skipping' + '\n');
	process.exit(0);
}

try {
	const { version } = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'));
	if (version !== EXPECTED_VERSION) {
		throw new Error(`[patch-expo-sqlite] expo-sqlite ${version} != ${EXPECTED_VERSION}: the prebuilt patch har is stale. Regenerate patches/expo-sqlite/library.har, update EXPECTED_VERSION here, and re-test JEX import/export on a device.`);
	}
} catch (error) {
	if (error && error.message && error.message.includes('[patch-expo-sqlite]')) {
		throw error;
	}
	// Reading the installed version failed; leave the copy in place and let the
	// version check script report the problem.
}

fs.copyFileSync(src, dst);
process.stdout.write('[patch-expo-sqlite] applied FTS3 close() double-free fix to expo-sqlite har' + '\n');
