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
	withArkTSPackageProvider,
	withEntryAbility,
	withIndexPage,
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

module.exports = function withJoplinHarmonyScaffold(config) {
	config = applyBuildProfile(config);
	config = applyPermissionReasons(config);
	config = applyWebView(config);
	config = applyBackButton(config);
	config = applyFonts(config);
	return config;
};
