// Helpers that turn expo-harmony template drift into a prebuild failure.
//
// Every plugin in this directory patches generated files by matching literal
// strings from expo-harmony's templates. A plain String.replace() silently does
// nothing when a new expo-harmony release changes a template; that is how the
// SDK 57 PackageProvider change dropped JoplinHarmonyPackage from the build.
// These helpers require each anchor to exist exactly once and point at the
// plugin that has to be updated.

const HINT = 'expo-harmony changed its generated template. Update the matching plugin in harmony-plugins/ and re-run prebuild.';

function requireString(value, { file, plugin }) {
	if (typeof value !== 'string') {
		const got = value === null ? 'null' : typeof value;
		throw new Error(`[joplin-harmony] ${plugin}: expected ${file} to contain text, got ${got}. ${HINT}`);
	}
}

function replaceOnce(source, anchor, replacement, { file, plugin }) {
	const label = JSON.stringify(anchor.length > 80 ? `${anchor.slice(0, 77)}...` : anchor);
	const first = source.indexOf(anchor);
	if (first < 0) {
		throw new Error(`[joplin-harmony] ${plugin}: anchor ${label} not found in ${file}. ${HINT}`);
	}
	if (source.indexOf(anchor, first + anchor.length) >= 0) {
		throw new Error(`[joplin-harmony] ${plugin}: anchor ${label} appears more than once in ${file}. ${HINT}`);
	}
	return source.slice(0, first) + replacement + source.slice(first + anchor.length);
}

module.exports = { requireString, replaceOnce };
