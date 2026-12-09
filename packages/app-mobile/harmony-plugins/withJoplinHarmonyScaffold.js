// Config plugin: one place for the HarmonyOS app scaffold that expo-harmony
// does not generate.
//
// It owns:
//   - the `$string:` reasons for app.json's `harmony.permissions`
//   - ArkWeb's lazy engine init in `EntryAbility.onCreate`
//   - the `onBackPress()` override in `pages/Index.ets`
//   - the icon font families (`rawfile/fonts` + `fontResourceByFontFamily`)
//   - removal of `signingConfig` from `build-profile.json5`
//
// Every template patch goes through anchor.js, so a new expo-harmony release
// fails prebuild instead of silently dropping the change.
const path = require('path');
const {
	HarmonyResources,
	withAppJson,
	withArkTSPackageProvider,
	withEntryAbility,
	withIndexPage,
	withMedia,
	withModuleJson,
	withProjectBuildProfile,
	withRawfile,
	withStrings,
} = require('@expo-harmony/config-plugins');
const { requireString, replaceOnce } = require('./anchor');

const PLUGIN = 'withJoplinHarmonyScaffold';

// --- Back button ---

const INDEX_FILE = 'pages/Index.ets';
const BACK_STRUCT_ANCHOR = 'struct Index {';
const ON_BACK_PRESS = `
  onBackPress(): boolean {
    this.rnohCoreContext?.dispatchBackPress();
    return true;
  }
`;

function applyBackButton(config) {
	const area = `${PLUGIN}/backButton`;
	return withIndexPage(config, (mod) => {
		const source = mod.modResults;
		requireString(source, { file: INDEX_FILE, plugin: area });
		if (source.includes('dispatchBackPress')) {
			return mod;
		}

		mod.modResults = replaceOnce(source, BACK_STRUCT_ANCHOR, BACK_STRUCT_ANCHOR + ON_BACK_PRESS, { file: INDEX_FILE, plugin: area });

		return mod;
	});
}

// --- ArkWeb lazy initialization ---

const ENTRY_ABILITY_FILE = 'entryability/EntryAbility.ets';
const ENTRY_IMPORT_ANCHOR = 'import { ExpoRNAbility } from \'@expo-harmony/expo\';';
const ENTRY_CLASS_ANCHOR = 'export default class EntryAbility extends ExpoRNAbility {';

const ENTRY_IMPORT_ADDITION = `
import { webview } from '@kit.ArkWeb';
import type { Want } from '@kit.AbilityKit';
import { AbilityConstant } from '@kit.AbilityKit';`;

const ON_CREATE_OVERRIDE = `
  override onCreate(want: Want, launch?: AbilityConstant.LaunchParam): void {
    webview.WebCookieManager.setLazyInitializeWebEngine(true);
    super.onCreate(want, launch);
  }
`;

function applyWebView(config) {
	const area = `${PLUGIN}/webView`;
	return withEntryAbility(config, (mod) => {
		const source = mod.modResults;
		requireString(source, { file: ENTRY_ABILITY_FILE, plugin: area });
		if (source.includes('setLazyInitializeWebEngine')) {
			return mod;
		}

		const withImport = replaceOnce(source, ENTRY_IMPORT_ANCHOR, ENTRY_IMPORT_ANCHOR + ENTRY_IMPORT_ADDITION, { file: ENTRY_ABILITY_FILE, plugin: area });
		mod.modResults = replaceOnce(withImport, ENTRY_CLASS_ANCHOR, ENTRY_CLASS_ANCHOR + ON_CREATE_OVERRIDE, { file: ENTRY_ABILITY_FILE, plugin: area });

		return mod;
	});
}

// --- Icon fonts ---

// Maps the JS-side `fontFamily` (the PostScript name set by
// `@react-native-vector-icons/common`'s `createIconSet`) to the source `.ttf`.
const FONTS = {
	'FontAwesome5Free-Regular': '@react-native-vector-icons/fontawesome5/fonts/FontAwesome5_Regular.ttf',
	'FontAwesome5Free-Solid': '@react-native-vector-icons/fontawesome5/fonts/FontAwesome5_Solid.ttf',
	'FontAwesome5Brands-Regular': '@react-native-vector-icons/fontawesome5/fonts/FontAwesome5_Brands.ttf',
	Ionicons: '@react-native-vector-icons/ionicons/fonts/Ionicons.ttf',
	MaterialDesignIcons: '@react-native-vector-icons/material-design-icons/fonts/MaterialDesignIcons.ttf',
};

const RAWFILE_FONTS_DIR = 'fonts';
const PACKAGE_PROVIDER_FILE = 'PackageProvider.ets';

function applyFonts(config) {
	const area = `${PLUGIN}/fonts`;
	const rawfiles = {};
	const entries = [];

	for (const [fontFamily, modulePath] of Object.entries(FONTS)) {
		const source = require.resolve(modulePath);
		const fileName = path.basename(source);
		rawfiles[`${RAWFILE_FONTS_DIR}/${fileName}`] = { source };
		entries.push(`    '${fontFamily}': $rawfile('${RAWFILE_FONTS_DIR}/${fileName}'),`);
	}

	config = withRawfile(config, {
		owner: 'joplin-harmony-fonts',
		files: rawfiles,
	});

	return withArkTSPackageProvider(config, (mod) => {
		const source = mod.modResults;
		requireString(source, { file: PACKAGE_PROVIDER_FILE, plugin: area });
		if (source.includes('fontResourceByFontFamily: {\n    \'FontAwesome5Free-Regular\'')) {
			return mod;
		}

		mod.modResults = replaceOnce(
			source,
			'fontResourceByFontFamily: {},',
			`fontResourceByFontFamily: {\n${entries.join('\n')}\n  },`,
			{ file: PACKAGE_PROVIDER_FILE, plugin: area },
		);

		return mod;
	});
}

// --- Permission reason strings ---

const STRINGS_FILE = 'resources/base/element/string.json';
const PERMISSION_REASONS = {
	joplin_permission_reason_location: '用于在笔记中保存创建位置',
	joplin_permission_reason_microphone: '用于录制语音备忘录',
};

function applyPermissionReasons(config) {
	const area = `${PLUGIN}/permissions`;
	return withStrings(config, (mod) => {
		const entry = mod.modResults.entry ??= {};
		if (!Array.isArray(entry.string)) {
			throw new Error(`[joplin-harmony] ${area}: expected ${STRINGS_FILE} to contain a string array. expo-harmony changed its generated template. Update the plugin and re-run prebuild.`);
		}

		for (const [name, value] of Object.entries(PERMISSION_REASONS)) {
			HarmonyResources.setString(entry, { name, value });
		}
		entry.string.sort((left, right) => left.name.localeCompare(right.name, 'en'));

		for (const [name, value] of Object.entries(PERMISSION_REASONS)) {
			const item = entry.string.find(candidate => candidate.name === name);
			if (!item || item.value !== value) {
				throw new Error(`[joplin-harmony] ${area}: failed to write ${name} to ${STRINGS_FILE}.`);
			}
		}

		return mod;
	});
}

// --- Build profile ---

function applyBuildProfile(config) {
	const area = `${PLUGIN}/buildProfile`;
	return withProjectBuildProfile(config, (mod) => {
		const products = mod.modResults.app?.products;

		if (!Array.isArray(products)) {
			throw new Error(`[joplin-harmony] ${area}: expected build-profile.json5 app.products to be an array. expo-harmony changed its generated template. Update the plugin and re-run prebuild.`);
		}

		for (const product of products) {
			delete product.signingConfig;
		}

		return mod;
	});
}

// --- Layered app icon ---

// HarmonyOS/AppGallery requires the package app icon to be a *layered* image
// (separate background + foreground), 1024x1024 each, square and without
// baked-in rounded corners or an opaque full-bleed frame. A single flattened
// rounded PNG is rejected during review ("rounded corners + transparent
// pixels"). We ship the two layers from assets/rebrand/harmony-icon and point
// AppScope/app.json5 at the layered-image descriptor.
const ICON_ASSET_DIR = 'assets/rebrand/harmony-icon';
const LAYERED_ICON_FILE = 'app_icon_layered.json';

function applyLayeredIcon(config) {
	const area = `${PLUGIN}/layeredIcon`;
	const assetDir = path.join(__dirname, '..', ICON_ASSET_DIR);

	const layeredContent = `${JSON.stringify({
		'layered-image': {
			background: '$media:app_icon_background',
			foreground: '$media:app_icon_foreground',
		},
	}, null, 2)}\n`;

	config = withMedia(config, (mod) => {
		const media = mod.modResults;
		// The launcher shows the *ability* icon (entry module), while app info uses
		// the AppScope app icon; write the layered resources to both scopes.
		for (const scope of ['app', 'entry']) {
			media[scope] = media[scope] ?? {};
			media[scope]['app_icon_background.png'] = { source: path.join(assetDir, 'app_icon_background.png') };
			media[scope]['app_icon_foreground.png'] = { source: path.join(assetDir, 'app_icon_foreground.png') };
			media[scope][LAYERED_ICON_FILE] = { content: layeredContent };
		}
		return mod;
	});

	config = withAppJson(config, (mod) => {
		const app = mod.modResults.app;
		if (!app || typeof app !== 'object' || Array.isArray(app)) {
			throw new Error(`[joplin-harmony] ${area}: expected AppScope/app.json5 to contain an "app" object. expo-harmony changed its generated template. Update the plugin and re-run prebuild.`);
		}
		app.icon = '$media:app_icon_layered';
		return mod;
	});

	config = withModuleJson(config, (mod) => {
		const moduleJson = mod.modResults.module ?? mod.modResults;
		const abilities = moduleJson?.abilities;
		if (!Array.isArray(abilities)) {
			throw new Error(`[joplin-harmony] ${area}: expected entry module.json5 to contain an "abilities" array. expo-harmony changed its generated template. Update the plugin and re-run prebuild.`);
		}
		for (const ability of abilities) {
			if (ability && typeof ability === 'object' && typeof ability.icon === 'string') {
				ability.icon = '$media:app_icon_layered';
			}
		}
		return mod;
	});

	return config;
}

module.exports = function withJoplinHarmonyScaffold(config) {
	config = applyBuildProfile(config);
	config = applyPermissionReasons(config);
	config = applyWebView(config);
	config = applyBackButton(config);
	config = applyFonts(config);
	config = applyLayeredIcon(config);
	return config;
};
