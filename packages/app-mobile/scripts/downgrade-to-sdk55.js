#!/usr/bin/env node
// Rewrites packages/app-mobile/package.json to the HarmonyOS POC baseline:
// Expo SDK 55 (React Native 0.83.x / React 19.2.0).
//
// Why: expo-harmony currently targets "Expo SDK 55 + RNOH 0.84.1". `dev` tracks
// RN 0.86.3 / SDK 57, which the HarmonyOS ecosystem has not reached yet.
//
// Run from packages/app-mobile:
//   node scripts/downgrade-to-sdk55.js
// Then, from the repo root: yarn install
//
// The exact expo-* module versions must be reconciled with expo-harmony's peer
// dependencies afterwards (see docs/harmony-poc.md). Do NOT run
// `expo install --fix`, which would move the pins again.

const fs = require('fs');
const path = require('path');

const pkgPath = path.resolve(__dirname, '..', 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));

// Core framework pins. @expo-harmony/* pin these exactly via peerDependencies,
// so they must match. See docs/harmony-poc.md.
const coreVersions = {
	'react': '19.2.0',
	'react-native': '0.83.6',
	'expo': '55.0.31',
	'expo-modules-core': '55.0.26',
	'react-native-nitro-modules': '0.31.11',
};

// Expo modules: @expo-harmony/expo-* pin these exact versions.
const expoModuleVersions = {
	'expo-audio': '55.0.18',
	'expo-camera': '55.0.23',
	'expo-image-manipulator': '55.0.21',
	'expo-local-authentication': '55.0.18',
	'expo-sqlite': '55.0.20',
};

const devVersions = {
	'@react-native/babel-preset': '0.83.6',
	'@react-native/metro-config': '0.83.6',
	'@react-native/typescript-config': '0.83.6',
	'@react-native-community/cli': '15.1.3',
	'@react-native-community/cli-platform-android': '15.1.3',
	'@react-native-community/cli-platform-ios': '15.1.3',
	'@types/react': '~19.2.0',
};

const apply = (section, versions) => {
	const applied = [];
	const missing = [];
	for (const [name, version] of Object.entries(versions)) {
		if (pkg[section] && name in pkg[section]) {
			pkg[section][name] = version;
			applied.push(`${name}@${version}`);
		} else {
			missing.push(name);
		}
	}
	return { applied, missing };
};

const dep = apply('dependencies', { ...coreVersions, ...expoModuleVersions });
const dev = apply('devDependencies', devVersions);

// The SDK 57 baseline uses a Yarn patch for expo; the SDK 55 baseline does not.
delete pkg.resolutions;

fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);

console.log('Updated', path.relative(process.cwd(), pkgPath));
console.log('\nDependencies set:');
for (const line of dep.applied) console.log('  ' + line);
console.log('\nDev dependencies set:');
for (const line of dev.applied) console.log('  ' + line);

const missing = [...dep.missing, ...dev.missing];
if (missing.length) {
	console.log('\nNot present in package.json (skipped): ' + missing.join(', '));
}

console.log('\nNext:');
console.log('  1. cd ../.. && yarn install');
console.log('  2. Add the HarmonyOS deps listed in docs/harmony-poc.md');
console.log('  3. npx expo-harmony doctor');
