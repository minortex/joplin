#!/usr/bin/env node
// Fails the install when a HarmonyOS port moves away from the versions the
// carried patches were verified against. Without this, a bumped port silently
// keeps the old patch behaviour (the HAR needles may still match) or ships an
// API-incompatible Metro redirect.
//
// When bumping a port on purpose, update the table below in the same commit and
// re-run `yarn harmony:verify` plus the device tests listed in
// docs/harmony-fork-changes.md.
//
// Exits 0 when the HarmonyOS packages are not installed (e.g. a desktop-only
// checkout), so it can live in postinstall.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(here, '..');
const repoRoot = path.resolve(appRoot, '../..');

// version = the version the port was verified against.
// reason  = what breaks (or must be re-tested) when it moves.
const EXPECTED = [
	{
		name: '@expo-harmony/expo-modules-core',
		version: '57.0.23-harmony.1',
		reason: 'patches/expo-modules-core rewrites its C++ sources',
	},
	{
		name: '@expo-harmony/expo-audio',
		version: '57.0.5-harmony.1',
		reason: 'patches/expo-audio rewrites its ArkTS sources',
	},
	{
		name: '@expo-harmony/expo-sqlite',
		version: '57.0.4-harmony.1',
		reason: 'patches/expo-sqlite ships a prebuilt library.har',
	},
	{
		name: '@react-native-ohos/react-native-fs',
		version: '2.20.2-beta.2',
		reason: 'metro.config.js redirects @dr.pogodin/react-native-fs to it',
	},
	{
		name: '@react-native-oh/react-native-harmony',
		version: '0.86.1',
		reason: '.yarn/patches pins this RNOH version',
	},
];

const readPackageVersion = (name) => {
	for (const root of [appRoot, repoRoot]) {
		const file = path.join(root, 'node_modules', name, 'package.json');
		if (fs.existsSync(file)) {
			try {
				return JSON.parse(fs.readFileSync(file, 'utf8')).version;
			} catch {
				return null;
			}
		}
	}
	return null;
};

const installed = EXPECTED.map(entry => ({ ...entry, actual: readPackageVersion(entry.name) }));

if (installed.every(entry => entry.actual === null)) {
	process.stdout.write('[check-harmony-port-versions] HarmonyOS packages not installed, skipping\n');
	process.exit(0);
}

const problems = [];
const mismatched = installed.filter(entry => entry.actual !== null && entry.actual !== entry.version);
for (const entry of mismatched) {
	problems.push(`${entry.name}: installed ${entry.actual}, verified ${entry.version} (${entry.reason})`);
}

// The RNOH resolutions and their patch filenames must agree with the installed
// RNOH version; otherwise a bump would keep installing the old release.
const rnoh = installed.find(entry => entry.name === '@react-native-oh/react-native-harmony');
if (rnoh && rnoh.actual !== null) {
	const rootPackageFile = path.join(repoRoot, 'package.json');
	const resolutions = JSON.parse(fs.readFileSync(rootPackageFile, 'utf8')).resolutions ?? {};
	const patchPattern = /\.yarn\/patches\/(@react-native-oh-[^#]*?npm-(\d+\.\d+\.\d+)-[0-9a-f]+\.patch)/;
	let sawRnohPatch = false;
	for (const value of Object.values(resolutions)) {
		if (typeof value !== 'string') continue;
		const match = value.match(patchPattern);
		if (!match) continue;
		sawRnohPatch = true;
		const [patchPath, patchVersion] = [match[1], match[2]];
		if (!fs.existsSync(path.join(repoRoot, '.yarn/patches', patchPath))) {
			problems.push(`package.json resolutions reference a missing patch: .yarn/patches/${patchPath}`);
		}
		if (patchVersion !== rnoh.actual) {
			problems.push(`RNOH ${rnoh.actual} no longer matches patch ${patchPath}; regenerate the patch or drop the resolution`);
		}
	}
	if (!sawRnohPatch) {
		problems.push('package.json no longer carries the @react-native-oh/react-native-harmony patch resolution; update this check when dropping the patch');
	}
}

// metro.config.js carries the fs redirect; a refactor that drops it would
// break profile startup without failing any other check.
const metroConfigFile = path.join(appRoot, 'metro.config.js');
if (fs.existsSync(metroConfigFile)) {
	const metroConfig = fs.readFileSync(metroConfigFile, 'utf8');
	if (!metroConfig.includes('@react-native-ohos/react-native-fs')) {
		problems.push('metro.config.js no longer redirects @dr.pogodin/react-native-fs to @react-native-ohos/react-native-fs');
	}
}

if (problems.length > 0) {
	throw new Error(`[check-harmony-port-versions] ${problems.length} HarmonyOS port check(s) failed:\n- ${problems.join('\n- ')}\n\nVerify the port, then update the EXPECTED table in scripts/check-harmony-port-versions.mjs and docs/harmony-fork-changes.md in the same commit.`);
}

process.stdout.write('[check-harmony-port-versions] port versions match the carried patches\n');
