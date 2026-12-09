// Config plugin: defer ArkWeb engine initialization on HarmonyOS.
//
// RNOH's networking layer reads cookies on every request (RN's XMLHttpRequest
// defaults `withCredentials` to true, so `handleCookies` is always set) via
// `WebCookieManager.fetchCookieSync`. By default the CookieManager API
// initializes the ArkWeb engine, so the engine was initialized on a worker
// thread during startup. The note WebView is created later on the UI thread;
// `CreateNWeb` then sees CEF as already initialized, skips the real init, and
// fails with `CreateNWeb: fail to create nweb instance` /
// `NWebImpl::InitWebEngine, isReady:0`, leaving the note body blank.
//
// `WebCookieManager.setLazyInitializeWebEngine(true)` (API 22+) makes cookie
// calls skip the engine init, deferring it to the first `<Web>` component or an
// explicit `initializeWebEngine()` call. It must run before any ArkWeb engine
// init, so this plugin injects it at the very start of `EntryAbility.onCreate`.
// See docs/harmony-poc.md.
const { withEntryAbility } = require('@expo-harmony/config-plugins');

const IMPORT_ANCHOR = 'import { ExpoRNAbility } from \'@expo-harmony/expo\';';
const CLASS_ANCHOR = 'export default class EntryAbility extends ExpoRNAbility {';

const IMPORT_ADDITION = `
import { webview } from '@kit.ArkWeb';
import type { Want } from '@kit.AbilityKit';
import { AbilityConstant } from '@kit.AbilityKit';`;

const ON_CREATE_OVERRIDE = `
  override onCreate(want: Want, launch?: AbilityConstant.LaunchParam): void {
    webview.WebCookieManager.setLazyInitializeWebEngine(true);
    super.onCreate(want, launch);
  }
`;

module.exports = function withJoplinHarmonyWebView(config) {
	return withEntryAbility(config, (mod) => {
		const source = mod.modResults;
		if (typeof source !== 'string' || source.includes('setLazyInitializeWebEngine')) {
			return mod;
		}

		mod.modResults = source
			.replace(IMPORT_ANCHOR, IMPORT_ANCHOR + IMPORT_ADDITION)
			.replace(CLASS_ANCHOR, CLASS_ANCHOR + ON_CREATE_OVERRIDE);

		return mod;
	});
};
