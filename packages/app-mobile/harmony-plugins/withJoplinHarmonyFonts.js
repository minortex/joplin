// Config plugin: register the icon fonts used by Joplin in the generated
// (CNG) HarmonyOS project.
//
// `@react-native-vector-icons/*` ships no HarmonyOS support: on HarmonyOS the
// icon components fall back to `Platform.select`'s `default` branch and set
// `fontFamily` to the font's PostScript name (e.g. `FontAwesome5Free-Solid`).
// RNOH never registers those families on its own, so every icon renders as a
// tofu box.
//
// RNOH exposes `RNInstanceOptions.fontResourceByFontFamily` for exactly this.
// This plugin copies the `.ttf` files into `rawfile/fonts/` and injects the
// family-to-`$rawfile` map into the generated `PackageProvider.ets`.
// See docs/harmony-poc.md.
const path = require('path');
const {
	withArkTSPackageProvider,
	withRawfile,
} = require('@expo-harmony/config-plugins');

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

module.exports = function withJoplinHarmonyFonts(config) {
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

	config = withArkTSPackageProvider(config, (mod) => {
		const source = mod.modResults;
		if (typeof source !== 'string' || source.includes('fontResourceByFontFamily: {\n    \'FontAwesome5Free-Regular\'')) {
			return mod;
		}

		mod.modResults = source.replace(
			'fontResourceByFontFamily: {},',
			`fontResourceByFontFamily: {\n${entries.join('\n')}\n  },`,
		);

		return mod;
	});

	return config;
};
