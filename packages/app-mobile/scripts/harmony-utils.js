// Shared helpers for the HarmonyOS verification scripts.
//
// Every command runs through scripts/harmony-env.sh so the DevEco toolchain
// (hdc, hvigor, ohpm, the libxml2 shim) is on PATH without callers having to
// source it first.
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const net = require('net');
const path = require('path');

const appDir = path.resolve(__dirname, '..');
const repoDir = path.resolve(appDir, '../..');
const envScript = path.join(__dirname, 'harmony-env.sh');
const cltDir = process.env.HARMONY_CLT || path.resolve(repoDir, '../clt26/command-line-tools');

const HARMONY_ENV = { ...process.env, JOPLIN_HARMONY_ENV: envScript };
// Resolve the bundle name through the dynamic config so the scripts follow
// JOPLIN_HARMONY_TARGET (a side-by-side test build has its own bundle name).
const resolveAppConfig = require(path.join(appDir, 'app.config.js'));
const appConfig = typeof resolveAppConfig === 'function'
	? resolveAppConfig({ config: JSON.parse(fs.readFileSync(path.join(appDir, 'app.json'), 'utf8')) })
	: resolveAppConfig;
const BUNDLE_NAME = appConfig.harmony?.bundleName;
const ABILITY_NAME = 'EntryAbility';
const UNSIGNED_HAP = path.join(appDir, 'harmony/entry/build/default/outputs/default/entry-default-unsigned.hap');
const SIGNED_HAP = path.join(appDir, 'harmony/entry/build/default/outputs/default/entry-default-signed.hap');
const METRO_LOG = path.join(appDir, '.expo/dev/logs/start.log');

function bashSpec(command, args) {
	return ['-lc', 'source "$JOPLIN_HARMONY_ENV"; exec "$@"', 'bash', command, ...args];
}

function run(command, args, { capture = false } = {}) {
	const result = spawnSync('bash', bashSpec(command, args), {
		cwd: appDir,
		env: HARMONY_ENV,
		stdio: capture ? 'pipe' : 'inherit',
		encoding: 'utf8',
	});
	if (result.error) throw result.error;
	if (result.status !== 0) {
		const output = capture ? `${result.stdout ?? ''}${result.stderr ?? ''}` : '';
		throw new Error(`Command failed with exit code ${result.status}: ${command} ${args.join(' ')}${output ? `\n${output}` : ''}`);
	}
	return result;
}

function runCapture(command, args) {
	const result = run(command, args, { capture: true });
	return `${result.stdout ?? ''}${result.stderr ?? ''}`;
}

function startLongRunning(command, args, logFile) {
	fs.mkdirSync(path.dirname(logFile), { recursive: true });
	const log = fs.openSync(logFile, 'a');
	const child = spawn('bash', bashSpec(command, args), {
		cwd: appDir,
		env: HARMONY_ENV,
		detached: true,
		stdio: ['ignore', log, log],
	});
	child.unref();
	return child;
}

function isPortOpen(port) {
	return new Promise(resolve => {
		const socket = net.connect({ port, host: '127.0.0.1' });
		socket.setTimeout(500);
		socket.once('connect', () => { socket.destroy(); resolve(true); });
		socket.once('timeout', () => { socket.destroy(); resolve(false); });
		socket.once('error', () => resolve(false));
	});
}

function sleep(milliseconds) {
	return new Promise(resolve => setTimeout(resolve, milliseconds));
}

async function waitFor(description, predicate, timeoutMs) {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		const result = await predicate();
		if (result) return result;
		await sleep(500);
	}
	throw new Error(`Timed out after ${Math.round(timeoutMs / 1000)}s waiting for ${description}.`);
}

function listDevices() {
	const output = runCapture('hdc', ['list', 'targets', '-v']);
	return output
		.split(/\r?\n/)
		.map(line => line.trim())
		.filter(line => line && !line.startsWith('[Empty]'))
		.map(line => line.split(/\s+/)[0])
		.filter(Boolean);
}

function hdc(device, args, options = {}) {
	const result = run('hdc', ['-t', device, ...args], options);
	return options.capture ? `${result.stdout ?? ''}${result.stderr ?? ''}` : result;
}

function readSince(file, offset) {
	let size;
	try {
		size = fs.statSync(file).size;
	} catch {
		return '';
	}
	const start = size < offset ? 0 : offset;
	const length = size - start;
	if (length <= 0) return '';
	const buffer = Buffer.alloc(length);
	const handle = fs.openSync(file, 'r');
	try {
		fs.readSync(handle, buffer, 0, length, start);
	} finally {
		fs.closeSync(handle);
	}
	return buffer.toString('utf8');
}

function fileSize(file) {
	try {
		return fs.statSync(file).size;
	} catch {
		return 0;
	}
}

function resolveSigningMaterial(signingFile, value) {
	const candidates = [
		path.isAbsolute(value) ? value : path.resolve(path.dirname(signingFile), value),
		path.resolve(repoDir, '../work/signing', path.basename(value)),
	];
	const found = candidates.find(candidate => fs.existsSync(candidate));
	if (!found) {
		throw new Error(`Signing material not found: ${value}. Update ${signingFile} or set HARMONY_SIGNING_CONFIG.`);
	}
	return found;
}

function signHap(unsignedHap, signedHap) {
	const JSON5 = require('json5');
	const signingFile = path.resolve(appDir, process.env.HARMONY_SIGNING_CONFIG || 'signing/joplin-debug.json5');
	if (!fs.existsSync(signingFile)) {
		throw new Error(`Signing config not found: ${signingFile}`);
	}
	const material = JSON5.parse(fs.readFileSync(signingFile, 'utf8')).material;
	const signTool = path.join(cltDir, 'sdk/default/openharmony/toolchains/lib/hap-sign-tool.jar');
	if (!fs.existsSync(signTool)) {
		throw new Error(`hap-sign-tool.jar not found at ${signTool}. Set HARMONY_CLT.`);
	}

	fs.rmSync(signedHap, { force: true });
	run('java', [
		'-jar', signTool,
		'sign-app',
		'-mode', 'localSign',
		'-keyAlias', material.keyAlias,
		'-keyPwd', material.keyPassword,
		'-keystorePwd', material.storePassword,
		'-signAlg', material.signAlg,
		'-appCertFile', resolveSigningMaterial(signingFile, material.certpath),
		'-profileFile', resolveSigningMaterial(signingFile, material.profile),
		'-keystoreFile', resolveSigningMaterial(signingFile, material.storeFile),
		'-inFile', unsignedHap,
		'-outFile', signedHap,
	], { capture: true });
}

module.exports = {
	ABILITY_NAME,
	BUNDLE_NAME,
	HARMONY_ENV,
	METRO_LOG,
	SIGNED_HAP,
	UNSIGNED_HAP,
	appDir,
	cltDir,
	fileSize,
	hdc,
	isPortOpen,
	listDevices,
	readSince,
	repoDir,
	run,
	runCapture,
	signHap,
	sleep,
	startLongRunning,
	waitFor,
};
