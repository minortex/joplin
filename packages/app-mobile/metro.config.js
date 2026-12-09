// Metro configuration for React Native
// https://reactnative.dev/docs/metro

// The technique below to get the symlinked packages to work with the Metro
// bundler comes from this comment:
//
// https://github.com/facebook/metro/issues/1#issuecomment-501143843
//
// Perhaps also investigate this technique as it's specifically for Lerna:
//
// https://github.com/facebook/metro/issues/1#issuecomment-511228599

const path = require('path');
const { mergeConfig, getDefaultConfig } = require('@react-native/metro-config');
const { getDefaultConfig: getExpoDefaultConfig } = require('expo/metro-config');

const localPackages = {
	'@joplin/lib': path.resolve(__dirname, '../lib/'),
	'@joplin/renderer': path.resolve(__dirname, '../renderer/'),
	'@joplin/turndown': path.resolve(__dirname, '../turndown/'),
	'@joplin/turndown-plugin-gfm': path.resolve(__dirname, '../turndown-plugin-gfm/'),
	'@joplin/editor': path.resolve(__dirname, '../editor/'),
	'@joplin/tools': path.resolve(__dirname, '../tools/'),
	'@joplin/utils': path.resolve(__dirname, '../utils/'),
	'@joplin/fork-htmlparser2': path.resolve(__dirname, '../fork-htmlparser2/'),
	'@joplin/whisper-voice-typing': path.resolve(__dirname, '../whisper-voice-typing/'),
	'@joplin/fork-uslug': path.resolve(__dirname, '../fork-uslug/'),
	'@joplin/react-native-saf-x': path.resolve(__dirname, '../react-native-saf-x/'),
	'@joplin/react-native-alarm-notification': path.resolve(__dirname, '../react-native-alarm-notification/'),
	'@joplin/fork-sax': path.resolve(__dirname, '../fork-sax/'),
	'@joplin/htmlpack': path.resolve(__dirname, '../htmlpack/'),
};

// cSpell:disable
// Some packages aren't available in react-native and thus must be polyfilled
// For example, this allows us to `import {resolve} from 'path'` rather than
// `const { resolve } = require('path-browserify')` ('path-browerify' doesn't have its own type
// definitions).
// cSpell:enable

const polyfilledPackages = {
	path: path.resolve(__dirname, './node_modules/path-browserify/'),
	crypto: path.resolve(__dirname, './utils/polyfills/crypto-polyfill/'),
};

const remappedPackages = {
	...localPackages,
	...polyfilledPackages,
	'@joplin/mobile-config': process.env.RUNNING_UI_TESTS
		? path.resolve(__dirname, 'config', 'config.testing.js')
		: path.resolve(__dirname, 'config', 'config.default.js'),
};

// Dependencies of the local packages are hoisted to the root node_modules
const watchedFolders = [path.resolve(__dirname, '../../node_modules')];
for (const [, v] of Object.entries(localPackages)) {
	watchedFolders.push(v);
}

const defaultConfig = getDefaultConfig(__dirname);

// Metro configuration
// https://facebook.github.io/metro/docs/configuration
//
// @type {import('metro-config').MetroConfig}
const config = {
	transformer: {
		getTransformOptions: async () => ({
			transform: {
				experimentalImportSupport: false,
				inlineRequires: true,
			},
		}),
	},
	resolver: {
		assetExts: [
			...defaultConfig.resolver.assetExts,

			// Allow loading .jpl plugin files
			'jpl',
		],

		// This configuration allows you to build React-Native modules and test
		// them without having to publish the module. Any exports provided by
		// your source should be added to the "target" parameter. Any import not
		// matched by a key in target will have to be located in the embedded
		// app's node_modules directory.
		//
		extraNodeModules: new Proxy(
			// The first argument to the Proxy constructor is passed as "target"
			// to the "get" method below. Put the names of the libraries
			// included in your reusable module as they would be imported when
			// the module is actually used.
			//
			remappedPackages,
			{
				get: (target, name) => {
					if (target.hasOwnProperty(name)) {
						return target[name];
					}
					return path.join(process.cwd(), `node_modules/${name}`);
				},
			},
		),
	},
	projectRoot: path.resolve(__dirname),
	watchFolders: watchedFolders,
};

module.exports = mergeConfig(defaultConfig, getExpoDefaultConfig(__dirname), config);

// The app imports `@dr.pogodin/react-native-fs` directly (fs-driver-rn,
// database-driver-react-native, shim-init-react). RNOH's HarmonyOS autolinking
// only declares the `react-native-fs` alias, so `@dr.pogodin/react-native-fs`
// is not redirected and its JS wrapper reads `getConstants().DocumentDirectoryPath`
// from the RNOH `ReactNativeFs` TurboModule — a key the HarmonyOS implementation
// does not expose (it returns `FileSandBoxPath`). That leaves
// `DocumentDirectoryPath` undefined and crashes profile startup. Redirect it to
// the HarmonyOS fork (same API surface) on the harmony platform only.
//
// This lives in the base resolver (not in withHarmonyConfig options) so that
// `fixedRuntime` stays true: expo-harmony disables the fixed runtime contract as
// soon as `resolveRequest`/`redirects`/`emptyModules` are passed to
// withHarmonyConfig, which then fails the build's runtime validation.
const previousResolveRequest = module.exports.resolver.resolveRequest;
const isDrPogodinFs = moduleName => moduleName === '@dr.pogodin/react-native-fs'
	|| moduleName.startsWith('@dr.pogodin/react-native-fs/');
module.exports.resolver.resolveRequest = (context, moduleName, platform) => {
	const resolve = previousResolveRequest ?? context.resolveRequest;
	if (platform === 'harmony' && isDrPogodinFs(moduleName)) {
		return resolve(context, moduleName.replace('@dr.pogodin/react-native-fs', '@react-native-ohos/react-native-fs'), platform);
	}
	return resolve(context, moduleName, platform);
};

// HarmonyOS (RNOH) support via expo-harmony. `withHarmonyConfig` is applied
// unconditionally but is a no-op unless EXPO_METRO_TARGET=harmony (which the
// expo-harmony CLI sets). Android/iOS/web builds are therefore unaffected.
// See docs/harmony-poc.md.
const { withHarmonyConfig } = require('@expo-harmony/metro-config');

// Upstream Expo CLI's multi-platform resolver asks expo-modules-autolinking for
// the "support package" of each platform. That package only knows about
// ios/android/web/tvos/macos and throws for anything else, so resolving a
// `harmony` module crashes with "No support package is known for platform".
// @expo-harmony/metro-config registers `harmony` through Expo's out-of-tree
// platform channel but does not teach this upstream lookup about it. Harmony
// has no separate React Native support package (RNOH is wired in separately),
// so report `null`, matching the web/devtools behaviour.
//
// `expo/internal/unstable-autolinking-exports` re-exports the platforms module
// through a live getter, so mutating the module export is picked up by Expo CLI.
if (process.env.EXPO_METRO_TARGET === 'harmony') {
	const platforms = require('expo-modules-autolinking/build/platforms/index.js');
	const getSupportPackageForPlatform = platforms.getSupportPackageForPlatform;
	if (typeof getSupportPackageForPlatform === 'function' && !getSupportPackageForPlatform.__joplinHarmonyPatched) {
		const patched = platform => platform === 'harmony' ? null : getSupportPackageForPlatform(platform);
		patched.__joplinHarmonyPatched = true;
		platforms.getSupportPackageForPlatform = patched;
	}
}

module.exports = withHarmonyConfig(module.exports, {
	enabled: process.env.EXPO_METRO_TARGET === 'harmony',
	projectRoot: path.resolve(__dirname),
	aliases: {
		// RNOH ships its own React build; see docs/harmony-poc.md.
		react: 'react-harmony',
	},
});
