#!/usr/bin/env node
/* eslint-disable no-console */
// yarn harmony:functional-test
//
// Device functional test driven through uitest (no screenshots needed for the
// assertions). It launches the debug app and checks: note list, note opening,
// search, sidebar/settings, the JEX import file picker and JEX export. The
// export check also guards the same-basename copy bug: exporting notes that
// have attached resources must not log "The file already exists." and silently
// drop them (see fs-driver-rn.ts copy()).
//
// Flags:
//   --device <id>        Target device/emulator (default: first connected)
//   --timeout <seconds>  Startup timeout (default: 180)
//   --keep-metro         Leave Metro running if this script started it
const fs = require('fs');
const path = require('path');
const {
	ABILITY_NAME,
	BUNDLE_NAME,
	METRO_LOG,
	appDir,
	fileSize,
	hdc,
	isPortOpen,
	listDevices,
	readSince,
	sleep,
	startLongRunning,
	waitFor,
} = require('./harmony-utils');

const args = process.argv.slice(2);
const hasFlag = name => args.includes(name);
const option = (name, fallback) => {
	const index = args.indexOf(name);
	return index === -1 ? fallback : args[index + 1];
};

const LAYOUT_REMOTE = '/data/local/tmp/joplin-functional-test.json';
const LAYOUT_LOCAL = path.join(appDir, 'harmony/functional-test-layout.json');
const FAILURE_SCREENSHOT = path.join(appDir, 'harmony/functional-test-failure.jpeg');
const results = [];

function parseBounds(node) {
	const match = /^\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]$/.exec(node.attributes?.bounds ?? '');
	if (!match) return null;
	const [x1, y1, x2, y2] = match.slice(1).map(Number);
	return { x1, y1, x2, y2, x: Math.round((x1 + x2) / 2), y: Math.round((y1 + y2) / 2) };
}

function flatten(node, output) {
	if (!node || typeof node !== 'object') return output;
	const attributes = node.attributes ?? {};
	output.push({ attributes, bounds: parseBounds(node), children: node.children ?? [] });
	for (const child of node.children ?? []) flatten(child, output);
	return output;
}

class Device {
	constructor(id) {
		this.id = id;
	}

	shell(command) {
		return hdc(this.id, ['shell', command], { capture: true });
	}

	dumpLayout() {
		this.shell(`uitest dumpLayout -p ${LAYOUT_REMOTE}`);
		fs.mkdirSync(path.dirname(LAYOUT_LOCAL), { recursive: true });
		hdc(this.id, ['file', 'recv', LAYOUT_REMOTE, LAYOUT_LOCAL], { capture: true });
		const raw = JSON.parse(fs.readFileSync(LAYOUT_LOCAL, 'utf8'));
		const roots = Array.isArray(raw) ? raw : [raw];
		return roots.flatMap(root => flatten(root, []));
	}

	click(node) {
		if (!node.bounds) throw new Error(`Node "${node.attributes?.text ?? node.attributes?.id}" has no bounds`);
		this.shell(`uitest uiInput click ${node.bounds.x} ${node.bounds.y}`);
	}

	keyBack() {
		this.shell('uitest uiInput keyEvent Back');
	}

	inputText(x, y, text) {
		this.shell(`uitest uiInput inputText ${x} ${y} ${text}`);
	}

	screenshot(target) {
		const remote = '/data/local/tmp/joplin-functional-test.jpeg';
		this.shell(`snapshot_display -f ${remote}`);
		hdc(this.id, ['file', 'recv', remote, target], { capture: true });
	}

	swipeUp() {
		this.shell('uitest uiInput swipe 660 1700 660 500 300');
	}
}

function textNode(nodes, text, contains = false) {
	return nodes.find(node => {
		const value = node.attributes?.text ?? '';
		return contains ? value.includes(text) : value === text;
	});
}

function nodeById(nodes, id) {
	return nodes.find(node => (node.attributes?.id ?? '').includes(id));
}

function nodeByDescription(nodes, description) {
	return nodes.find(node => (node.attributes?.description ?? node.attributes?.accessibilityText ?? '') === description);
}

// The list header has two icon buttons without text: search on the left, sort
// on the right. Pick the leftmost clickable node in that header strip.
function listHeaderIcon(nodes, xFrom) {
	return nodes
		.filter(node => node.bounds && node.bounds.y1 >= 117 && node.bounds.y2 <= 270 && node.bounds.x1 >= xFrom)
		.sort((a, b) => a.bounds.x1 - b.bounds.x1)[0];
}

async function waitForLayout(device, description, predicate, timeoutMs = 20000) {
	return waitFor(description, async () => {
		const nodes = device.dumpLayout();
		return predicate(nodes) ? nodes : null;
	}, timeoutMs);
}

// A Back press may only dismiss the keyboard or an overlay; retry once.
async function backToLayout(device, description, predicate, timeoutMs = 12000) {
	device.keyBack();
	try {
		return await waitForLayout(device, description, predicate, timeoutMs);
	} catch {
		device.keyBack();
		return waitForLayout(device, description, predicate, timeoutMs);
	}
}

// Scroll a long list (e.g. Settings) until a node with the given text is fully
// within the viewport. Matching only `contains` is not enough: the settings list
// exposes a title+subtitle Button whose combined text matches even while it sits
// as a sliver at the very bottom edge, before any scrolling has happened.
async function scrollToText(device, text, maxSwipes = 8) {
	const inViewport = nodes => nodes.find(node => {
		const value = node.attributes?.text ?? '';
		const b = node.bounds;
		return value.includes(text) && b && b.y1 > 300 && b.y2 < 1950;
	});
	for (let i = 0; i < maxSwipes; i++) {
		const nodes = device.dumpLayout();
		if (inViewport(nodes)) return nodes;
		device.swipeUp();
		await sleep(600);
	}
	return device.dumpLayout();
}

function record(name, ok, detail = '') {
	results.push({ name, ok, detail });
	console.log(`${ok ? '  ✓' : '  ✗'} ${name}${detail ? ` (${detail})` : ''}`);
}

async function runChecks(device, logOffset) {
	console.log('\nUI checks');

	console.log('- note list');
	let nodes = await waitForLayout(device, 'note list', ns => textNode(ns, 'Welcome to Joplin on HarmonyOS'), 30000);
	record('note list renders', Boolean(textNode(nodes, 'Welcome to Joplin on HarmonyOS')));

	console.log('- open note');
	device.click(textNode(nodes, 'Welcome to Joplin on HarmonyOS'));
	await waitFor('note body render', () => /Render complete\./.test(readSince(METRO_LOG, logOffset)), 30000);
	record('note opens and renders Markdown', true);

	console.log('- back to list');
	device.keyBack();
	nodes = await waitForLayout(device, 'note list after back', ns => textNode(ns, 'Notes about the port'));
	record('back returns to note list', Boolean(textNode(nodes, 'Notes about the port')));

	console.log('- search');
	const searchButton = listHeaderIcon(nodes, 1000);
	if (!searchButton) throw new Error('Could not find the search button in the list header');
	device.click(searchButton);
	nodes = await waitForLayout(device, 'search screen', ns => nodeById(ns, 'search-bar'));
	const searchBar = nodeById(nodes, 'search-bar');
	device.inputText(searchBar.bounds.x, searchBar.bounds.y, 'Welcome');
	// The `text` attribute of the search-bar TextInput is unreliable in uitest
	// dumps (often empty while the IME is up), so assert on the result rows.
	nodes = await waitForLayout(device, 'search results', ns => Boolean(textNode(ns, 'Welcome to Joplin', true)));
	record('search finds notes', Boolean(textNode(nodes, 'Welcome to Joplin', true)));

	console.log('- settings');
	nodes = await backToLayout(device, 'list after search', ns => textNode(ns, 'Notes about the port'));
	const menuButton = nodeByDescription(nodes, '显示/隐藏边栏');
	if (!menuButton) throw new Error('Could not find the sidebar button');
	device.click(menuButton);
	nodes = await waitForLayout(device, 'sidebar', ns => textNode(ns, '设置'));
	device.click(textNode(nodes, '设置'));
	nodes = await waitForLayout(device, 'settings', ns => textNode(ns, '常规') && textNode(ns, '同步'));
	record('settings screen opens', true);

	console.log('- JEX import picker');
	nodes = await scrollToText(device, '导入和导出');
	if (!textNode(nodes, '导入和导出', true)) throw new Error('Could not find "导入和导出" in settings after scrolling');
	device.click(textNode(nodes, '导入和导出', true));
	nodes = await waitForLayout(device, 'import/export', ns => textNode(ns, '从 JEX 导入'));
	device.click(textNode(nodes, '从 JEX 导入'));
	nodes = await waitForLayout(device, 'system file picker', ns => textNode(ns, '完成') || textNode(ns, '最近'), 15000);
	const picker = textNode(nodes, '完成') || textNode(nodes, '最近');
	record('import opens the system file picker', Boolean(picker));
	nodes = await backToLayout(device, 'import/export after picker', ns => textNode(ns, '从 JEX 导入'));

	console.log('- JEX export');
	// Exports that include attached resources go through fsDriver().copy() with
	// source and destination sharing a basename. Before the fix the Harmony RNFS
	// port rejected those copies ("The file already exists."), silently dropping
	// the resources. Capture the log so we can assert the copy now succeeds.
	const exportLogOffset = fileSize(METRO_LOG);
	device.click(textNode(nodes, '将所有笔记导出为 JEX'));
	nodes = await waitForLayout(device, 'export share sheet', ns => textNode(ns, '分享') && textNode(ns, 'jex-export.jex'), 30000);
	const shareSheet = Boolean(textNode(nodes, '分享') && textNode(nodes, 'jex-export.jex'));
	record('export creates and shares the JEX file', shareSheet);

	const exportLog = readSince(METRO_LOG, exportLogOffset);
	const existsError = /The file already exists/.test(exportLog);
	record('export copies resources without "already exists"', !existsError, existsError ? 'found "The file already exists." in log' : 'no exists error');

	await backToLayout(device, 'import/export after share', ns => textNode(ns, '从 JEX 导入'));
}

async function main() {
	if (!BUNDLE_NAME) {
		console.error('app.json does not set harmony.bundleName');
		process.exit(2);
	}

	const devices = listDevices();
	const device = option('--device', null) || devices[0];
	if (!device) {
		throw new Error('No HarmonyOS device found. Connect one or pass --device <id> (hdc list targets).');
	}
	const timeoutMs = Number(option('--timeout', '180')) * 1000;
	const keepMetro = hasFlag('--keep-metro');
	console.log(`Device: ${device}`);
	console.log(`Bundle: ${BUNDLE_NAME}`);

	let metroStarted = false;
	let metroChild;
	try {
		if (await isPortOpen(8081)) {
			console.log('Metro already running on :8081');
		} else {
			console.log('Starting Metro');
			const metroLog = path.join(appDir, '.expo/dev/logs/functional-test-metro.log');
			fs.mkdirSync(path.dirname(metroLog), { recursive: true });
			fs.writeFileSync(metroLog, '');
			metroChild = startLongRunning(path.join(appDir, 'node_modules/.bin/expo-harmony'), ['start'], metroLog);
			metroStarted = true;
			await waitFor('Metro on :8081', () => isPortOpen(8081), 120000);
		}

		const forwards = hdc(device, ['fport', 'ls'], { capture: true });
		if (!forwards.includes('tcp:8081')) {
			console.log('Forwarding Metro port');
			hdc(device, ['rport', 'tcp:8081', 'tcp:8081']);
		}

		const logOffset = fileSize(METRO_LOG);
		console.log('Launching app');
		try {
			hdc(device, ['shell', `aa force-stop ${BUNDLE_NAME}`], { capture: true });
		} catch {
			// The app was not running.
		}
		const launchOutput = hdc(device, ['shell', `aa start -a ${ABILITY_NAME} -b ${BUNDLE_NAME}`], { capture: true });
		if (!/start ability successfully/i.test(launchOutput)) {
			throw new Error(`Ability did not start:\n${launchOutput}`);
		}

		console.log('Waiting for startup');
		await waitFor('Application is ready', () => /Application is ready/.test(readSince(METRO_LOG, logOffset)), timeoutMs);

		await runChecks(new Device(device), logOffset);
	} catch (error) {
		try {
			new Device(device).screenshot(FAILURE_SCREENSHOT);
			console.error(`\nFailure screenshot: ${FAILURE_SCREENSHOT}`);
		} catch {
			// Best effort.
		}
		throw error;
	} finally {
		if (metroStarted && metroChild && !keepMetro) {
			try {
				process.kill(-metroChild.pid, 'SIGTERM');
			} catch {
				// Already stopped.
			}
		}
	}

	const failed = results.filter(result => !result.ok);
	console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
	if (failed.length > 0) {
		throw new Error(`Failed checks:\n${failed.map(result => `- ${result.name}${result.detail ? `: ${result.detail}` : ''}`).join('\n')}`);
	}
}

main().then(() => {
	console.log('\nharmony:functional-test passed');
}).catch(error => {
	console.error(`\nharmony:functional-test failed:\n${error.message}`);
	process.exit(1);
});
