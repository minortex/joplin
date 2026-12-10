'use strict';

// Dynamic Expo config.
//
// app.json holds the canonical (production) config. This hook does two things:
//
//  * forwards the signing config selected by the build script
//    (EXPO_HARMONY_SIGNING_CONFIG_FILE) into the generated Harmony project;
//  * applies the overrides of a build target (JOPLIN_HARMONY_TARGET), which is
//    how a second variant - e.g. a `*.test` bundle installed next to the
//    production app - is built without editing app.json.
//
// Targets live in signing/targets.json5; see signing/targets.example.json5 and
// scripts/build-harmony.sh.

const fs = require('fs');
const path = require('path');
const JSON5 = require('json5');

// Keys a target may override. Anything else in the definition (signing
// config, build mode, ...) is build bookkeeping and is ignored here.
const OVERRIDABLE_HARMONY_KEYS = ['bundleName', 'label', 'versionCode', 'versionName'];

const targetsFile = () => process.env.JOPLIN_HARMONY_TARGETS
	? path.resolve(__dirname, process.env.JOPLIN_HARMONY_TARGETS)
	: path.join(__dirname, 'signing/targets.json5');

function readTarget(name) {
	const file = targetsFile();
	if (!fs.existsSync(file)) {
		throw new Error(`JOPLIN_HARMONY_TARGET=${name} but ${file} does not exist. Copy signing/targets.example.json5 and fill it in.`);
	}
	const targets = JSON5.parse(fs.readFileSync(file, 'utf8')).targets ?? {};
	const target = targets[name];
	if (!target) {
		throw new Error(`Unknown HarmonyOS target "${name}". Known targets: ${Object.keys(targets).join(', ') || '(none)'}`);
	}
	return target;
}

function applyTarget(harmony, target, name) {
	const result = { ...harmony };
	for (const key of OVERRIDABLE_HARMONY_KEYS) {
		if (target[key] !== undefined) result[key] = target[key];
	}
	if (!result.bundleName) {
		throw new Error(`Target "${name}" does not define harmony.bundleName`);
	}
	return result;
}

module.exports = ({ config }) => {
	const result = { ...config, harmony: { ...config.harmony } };

	const targetName = process.env.JOPLIN_HARMONY_TARGET;
	if (targetName) {
		const target = readTarget(targetName);
		result.harmony = applyTarget(result.harmony, target, targetName);
		if (target.displayName) result.displayName = target.displayName;
		if (target.icon) result.icon = target.icon;
	}

	const signingConfigFile = process.env.EXPO_HARMONY_SIGNING_CONFIG_FILE;
	if (signingConfigFile) result.harmony.signingConfigFile = signingConfigFile;

	return result;
};
