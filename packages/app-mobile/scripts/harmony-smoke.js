#!/usr/bin/env node
/* eslint-disable no-console */
// yarn harmony:smoke
//
// Device smoke test for a HarmonyOS build: signs and installs the HAP, starts
// Metro if needed, launches the app, then asserts that startup completed without
// known JS failures. Device must be connected (`hdc list targets`).
//
// Flags:
//   --device <id>        Target device/emulator (default: first connected)
//   --build              Build the HAP before installing
//   --variant <v>        Build variant when --build is used (default: debug)
//   --timeout <seconds>  Startup timeout (default: 180)
//   --keep-metro         Leave Metro running if this script started it
const fs = require('fs');
const path = require('path');
const {
	ABILITY_NAME,
	BUNDLE_NAME,
	METRO_LOG,
	SIGNED_HAP,
	UNSIGNED_HAP,
	appDir,
	fileSize,
	hdc,
	isPortOpen,
	listDevices,
	readSince,
	run,
	signHap,
	startLongRunning,
	waitFor,
} = require('./harmony-utils');

const args = process.argv.slice(2);
const hasFlag = name => args.includes(name);
const option = (name, fallback) => {
	const index = args.indexOf(name);
	return index === -1 ? fallback : args[index + 1];
};

const BANNED = [
	/Couldn't find Turbo Module/,
	/No such property/,
	/Render Error/,
	/Uncaught \(in promise/,
	/TypeError: undefined is not a function/,
];

const variant = option('--variant', 'debug');
const timeoutMs = Number(option('--timeout', '180')) * 1000;
const keepMetro = hasFlag('--keep-metro');
const smokeLog = path.join(appDir, 'harmony/smoke.log');
const metroSmokeLog = path.join(appDir, '.expo/dev/logs/smoke-metro.log');

if (!BUNDLE_NAME) {
	console.error('app.json does not set harmony.bundleName');
	process.exit(2);
}

async function main() {
	if (!['debug', 'release'].includes(variant)) {
		throw new Error(`Invalid --variant: ${variant} (expected debug or release)`);
	}

	const devices = listDevices();
	const device = option('--device', null) || devices[0];
	if (!device) {
		throw new Error('No HarmonyOS device found. Connect one or pass --device <id> (hdc list targets).');
	}
	console.log(`Device: ${device}`);
	console.log(`Bundle: ${BUNDLE_NAME}`);

	if (hasFlag('--build') || !fs.existsSync(UNSIGNED_HAP)) {
		console.log(`\nBuilding ${variant} HAP (incremental)`);
		run(path.join(appDir, 'node_modules/.bin/expo-harmony'), ['build', '--variant', variant]);
	}
	if (!fs.existsSync(UNSIGNED_HAP)) {
		throw new Error(`Missing ${UNSIGNED_HAP}. Run yarn harmony:verify first.`);
	}

	console.log('\nSigning HAP');
	signHap(UNSIGNED_HAP, SIGNED_HAP);
	if (!fs.existsSync(SIGNED_HAP)) {
		throw new Error(`Signing did not produce ${SIGNED_HAP}`);
	}

	let metroStarted = false;
	let metroChild;
	let watches = [];
	const readLogs = () => watches.map(watch => readSince(watch.file, watch.offset)).join('\n');

	try {
		if (await isPortOpen(8081)) {
			console.log('\nMetro already running on :8081');
		} else {
			console.log('\nStarting Metro');
			fs.mkdirSync(path.dirname(metroSmokeLog), { recursive: true });
			fs.writeFileSync(metroSmokeLog, '');
			metroChild = startLongRunning(path.join(appDir, 'node_modules/.bin/expo-harmony'), ['start'], metroSmokeLog);
			metroStarted = true;
			await waitFor('Metro on :8081', () => isPortOpen(8081), 120000);
		}

		watches = [{ file: METRO_LOG, offset: fileSize(METRO_LOG) }];
		if (metroStarted) {
			watches.push({ file: metroSmokeLog, offset: 0 });
		}

		const forwards = hdc(device, ['fport', 'ls'], { capture: true });
		if (!forwards.includes('tcp:8081')) {
			console.log('Forwarding Metro port');
			hdc(device, ['rport', 'tcp:8081', 'tcp:8081']);
		}

		console.log('Installing HAP');
		hdc(device, ['install', '-r', SIGNED_HAP]);

		console.log('Launching app');
		try {
			hdc(device, ['shell', `aa force-stop ${BUNDLE_NAME}`]);
		} catch {
			// The app was not running.
		}
		const launchOutput = hdc(device, ['shell', `aa start -a ${ABILITY_NAME} -b ${BUNDLE_NAME}`], { capture: true });
		if (!/start ability successfully/i.test(launchOutput)) {
			throw new Error(`Ability did not start:\n${launchOutput}`);
		}

		console.log('Waiting for startup');
		await waitFor('Application is ready', () => {
			const text = readLogs();
			for (const pattern of BANNED) {
				const match = text.match(pattern);
				if (match) {
					throw new Error(`Startup failed with "${match[0]}". See ${smokeLog}`);
				}
			}
			return /Application is ready/.test(text);
		}, timeoutMs);

		fs.writeFileSync(smokeLog, readLogs());
		console.log(`\nApplication is ready. Log slice: ${smokeLog}`);
	} catch (error) {
		fs.mkdirSync(path.dirname(smokeLog), { recursive: true });
		const text = readLogs();
		fs.writeFileSync(smokeLog, text);
		const tail = text.split(/\r?\n/).filter(Boolean).slice(-40).join('\n');
		throw new Error(`${error.message}\n\nLast log lines:\n${tail}`);
	} finally {
		if (metroStarted && metroChild && !keepMetro) {
			try {
				process.kill(-metroChild.pid, 'SIGTERM');
			} catch {
				// Already stopped.
			}
		}
	}
}

main().catch(error => {
	console.error(`\nharmony:smoke failed:\n${error.message}`);
	process.exit(1);
});
