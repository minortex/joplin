#!/usr/bin/env node
/* eslint-disable no-console */
// yarn harmony:verify
//
// No-device checks that must pass before a HarmonyOS HAP is worth shipping:
//   1. CNG drift (expo-harmony prebuild --check)
//   2. TypeScript
//   3. HAP build (incremental; never a full prebuild, which drops the native cache)
//
// Flags:
//   --variant debug|release   Build variant (default: debug)
//   --skip-prebuild           Skip the CNG drift check
//   --skip-tsc                Skip TypeScript
//   --skip-build              Only run the checks, do not build
const path = require('path');
const { appDir, run } = require('./harmony-utils');

const args = process.argv.slice(2);
const hasFlag = name => args.includes(name);
const option = (name, fallback) => {
	const index = args.indexOf(name);
	return index === -1 ? fallback : args[index + 1];
};

const bin = name => path.join(appDir, 'node_modules/.bin', name);
const variant = option('--variant', 'debug');
if (!['debug', 'release'].includes(variant)) {
	console.error(`Invalid --variant: ${variant} (expected debug or release)`);
	process.exit(2);
}

const steps = [];
if (!hasFlag('--skip-prebuild')) {
	steps.push(['CNG drift', () => run(bin('expo-harmony'), ['prebuild', '--check'])]);
}
if (!hasFlag('--skip-tsc')) {
	steps.push(['TypeScript', () => run(bin('tsc'), ['--project', 'tsconfig.json'])]);
}
if (!hasFlag('--skip-build')) {
	steps.push([`HAP (${variant})`, () => run(bin('expo-harmony'), ['build', '--variant', variant])]);
}

let failures = 0;
const startedAt = Date.now();
for (const [index, [name, action]] of steps.entries()) {
	const stepStartedAt = Date.now();
	console.log(`\n[${index + 1}/${steps.length}] ${name}`);
	try {
		action();
		console.log(`[${index + 1}/${steps.length}] ${name}: ok (${((Date.now() - stepStartedAt) / 1000).toFixed(1)}s)`);
	} catch (error) {
		failures++;
		console.error(`\n[joplin-harmony] ${name} failed:\n${error.message}`);
		if (name === 'CNG drift') {
			console.error('\nApply the drift with:\n  node_modules/.bin/expo-harmony prebuild --no-clean\nDo not run prebuild without --no-clean; it drops the native build cache.');
		}
		break;
	}
}

const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
if (failures) {
	console.error(`\nharmony:verify failed after ${seconds}s`);
	process.exit(1);
}
console.log(`\nharmony:verify passed in ${seconds}s`);
