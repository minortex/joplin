/*
 * Config plugin: register Joplin's HarmonyOS TurboModules in the generated
 * (CNG) HarmonyOS project.
 *
 * The `harmony/` directory is a prebuild artifact (git-ignored), so it must not
 * be hand-edited. This plugin injects ArkTS sources through
 * `withHarmonyGeneratedFiles` and mounts the resulting RNOHPackage into the
 * generated `entry/src/main/ets/PackageProvider.ets` via
 * `withArkTSPackageProvider`.
 *
 * This is the recommended way to fill in native modules that have no HarmonyOS
 * implementation: RNOH only supports TurboModules, and it dispatches by name, so
 * registering e.g. `RNCClipboard` here makes the stock
 * `@react-native-clipboard/clipboard` package work without any JS shim.
 * See docs/harmony-poc.md.
 */
const path = require('path');
const {
	withArkTSPackageProvider,
	withCppPackageProvider,
	withCMakeLists,
	withHarmonyGeneratedFiles,
} = require('@expo-harmony/config-plugins');

const HARMONY_TURBOMODULES_DIR = 'entry/src/main/ets/joplin';
const HARMONY_CPP_DIR = 'entry/src/main/cpp/joplin';

module.exports = function withJoplinHarmonyTurboModules(config) {
	config = withHarmonyGeneratedFiles(config, {
		owner: 'joplin-harmony-turbomodules',
		files: {
			[`${HARMONY_TURBOMODULES_DIR}/RNCClipboardTurboModule.ets`]: {
				source: path.join(__dirname, 'turbomodules', 'RNCClipboardTurboModule.ets'),
			},
			[`${HARMONY_TURBOMODULES_DIR}/JoplinHarmonyPackage.ets`]: {
				source: path.join(__dirname, 'turbomodules', 'JoplinHarmonyPackage.ets'),
			},
			[`${HARMONY_TURBOMODULES_DIR}/RNCNetInfoTurboModule.ets`]: {
				source: path.join(__dirname, 'turbomodules', 'RNCNetInfoTurboModule.ets'),
			},
			[`${HARMONY_TURBOMODULES_DIR}/RNCGeolocationTurboModule.ets`]: {
				source: path.join(__dirname, 'turbomodules', 'RNCGeolocationTurboModule.ets'),
			},
			[`${HARMONY_TURBOMODULES_DIR}/RNGetRandomValuesTurboModule.ets`]: {
				source: path.join(__dirname, 'turbomodules', 'RNGetRandomValuesTurboModule.ets'),
			},
			[`${HARMONY_TURBOMODULES_DIR}/JoplinDocumentPickerTurboModule.ets`]: {
				source: path.join(__dirname, 'turbomodules', 'JoplinDocumentPickerTurboModule.ets'),
			},
			[`${HARMONY_TURBOMODULES_DIR}/JoplinCryptoTurboModule.ets`]: {
				source: path.join(__dirname, 'turbomodules', 'JoplinCryptoTurboModule.ets'),
			},
			[`${HARMONY_TURBOMODULES_DIR}/JoplinRsaTurboModule.ets`]: {
				source: path.join(__dirname, 'turbomodules', 'JoplinRsaTurboModule.ets'),
			},
			[`${HARMONY_TURBOMODULES_DIR}/JoplinWebDavTurboModule.ets`]: {
				source: path.join(__dirname, 'turbomodules', 'JoplinWebDavTurboModule.ets'),
			},
			[`${HARMONY_TURBOMODULES_DIR}/JoplinPermissionsTurboModule.ets`]: {
				source: path.join(__dirname, 'turbomodules', 'JoplinPermissionsTurboModule.ets'),
			},
			// C++ half of the ArkTS TurboModules. RNOH only exposes the methods
			// listed in a C++ `ArkTSTurboModule`'s `methodMap_`; the ArkTS class
			// alone is not enough (the bridge reports "Couldn't find Turbo Module
			// on the ArkTs side ... CPP side?" otherwise).
			[`${HARMONY_CPP_DIR}/RNCClipboardSpec.h`]: {
				source: path.join(__dirname, 'turbomodules', 'RNCClipboardSpec.h'),
			},
			[`${HARMONY_CPP_DIR}/RNCClipboardSpec.cpp`]: {
				source: path.join(__dirname, 'turbomodules', 'RNCClipboardSpec.cpp'),
			},
			[`${HARMONY_CPP_DIR}/RNCNetInfoSpec.h`]: {
				source: path.join(__dirname, 'turbomodules', 'RNCNetInfoSpec.h'),
			},
			[`${HARMONY_CPP_DIR}/RNCNetInfoSpec.cpp`]: {
				source: path.join(__dirname, 'turbomodules', 'RNCNetInfoSpec.cpp'),
			},
			[`${HARMONY_CPP_DIR}/RNCGeolocationSpec.h`]: {
				source: path.join(__dirname, 'turbomodules', 'RNCGeolocationSpec.h'),
			},
			[`${HARMONY_CPP_DIR}/RNCGeolocationSpec.cpp`]: {
				source: path.join(__dirname, 'turbomodules', 'RNCGeolocationSpec.cpp'),
			},
			[`${HARMONY_CPP_DIR}/RNGetRandomValuesSpec.h`]: {
				source: path.join(__dirname, 'turbomodules', 'RNGetRandomValuesSpec.h'),
			},
			[`${HARMONY_CPP_DIR}/RNGetRandomValuesSpec.cpp`]: {
				source: path.join(__dirname, 'turbomodules', 'RNGetRandomValuesSpec.cpp'),
			},
			[`${HARMONY_CPP_DIR}/JoplinDocumentPickerSpec.h`]: {
				source: path.join(__dirname, 'turbomodules', 'JoplinDocumentPickerSpec.h'),
			},
			[`${HARMONY_CPP_DIR}/JoplinDocumentPickerSpec.cpp`]: {
				source: path.join(__dirname, 'turbomodules', 'JoplinDocumentPickerSpec.cpp'),
			},
			[`${HARMONY_CPP_DIR}/JoplinCryptoSpec.h`]: {
				source: path.join(__dirname, 'turbomodules', 'JoplinCryptoSpec.h'),
			},
			[`${HARMONY_CPP_DIR}/JoplinCryptoSpec.cpp`]: {
				source: path.join(__dirname, 'turbomodules', 'JoplinCryptoSpec.cpp'),
			},
			[`${HARMONY_CPP_DIR}/JoplinRsaSpec.h`]: {
				source: path.join(__dirname, 'turbomodules', 'JoplinRsaSpec.h'),
			},
			[`${HARMONY_CPP_DIR}/JoplinRsaSpec.cpp`]: {
				source: path.join(__dirname, 'turbomodules', 'JoplinRsaSpec.cpp'),
			},
			[`${HARMONY_CPP_DIR}/JoplinWebDavSpec.h`]: {
				source: path.join(__dirname, 'turbomodules', 'JoplinWebDavSpec.h'),
			},
			[`${HARMONY_CPP_DIR}/JoplinWebDavSpec.cpp`]: {
				source: path.join(__dirname, 'turbomodules', 'JoplinWebDavSpec.cpp'),
			},
			[`${HARMONY_CPP_DIR}/JoplinPermissionsSpec.h`]: {
				source: path.join(__dirname, 'turbomodules', 'JoplinPermissionsSpec.h'),
			},
			[`${HARMONY_CPP_DIR}/JoplinPermissionsSpec.cpp`]: {
				source: path.join(__dirname, 'turbomodules', 'JoplinPermissionsSpec.cpp'),
			},
			[`${HARMONY_CPP_DIR}/JoplinHarmonyCppPackage.h`]: {
				source: path.join(__dirname, 'turbomodules', 'JoplinHarmonyCppPackage.h'),
			},
			[`${HARMONY_CPP_DIR}/JoplinHarmonyCppPackage.cpp`]: {
				source: path.join(__dirname, 'turbomodules', 'JoplinHarmonyCppPackage.cpp'),
			},
		},
	});

	config = withArkTSPackageProvider(config, (mod) => {
		const source = mod.modResults;
		if (typeof source !== 'string' || source.includes('JoplinHarmonyPackage')) {
			return mod;
		}

		mod.modResults = source
			.replace(
				"import { createRNOHPackages } from './RNOHPackagesFactory';",
				"import { createRNOHPackages } from './RNOHPackagesFactory';\n"
				+ "import { JoplinHarmonyPackage } from './joplin/JoplinHarmonyPackage';",
			)
			.replace(
				'return createRNOHPackages(context, runtimeConfig);',
				'return [\n'
				+ '    ...createRNOHPackages(context, runtimeConfig),\n'
				+ '    new JoplinHarmonyPackage(context),\n'
				+ '  ];',
			);

		return mod;
	});

	config = withCppPackageProvider(config, (mod) => {
		const source = mod.modResults;
		if (typeof source !== 'string' || source.includes('JoplinHarmonyCppPackage')) {
			return mod;
		}

		mod.modResults = source
			.replace(
				'#include "rnoh_codegen/generated/RNOHGeneratedPackage.h"',
				'#include "rnoh_codegen/generated/RNOHGeneratedPackage.h"\n'
				+ '#include "joplin/JoplinHarmonyCppPackage.h"',
			)
			.replace(
				'packages.push_back(std::make_shared<rnoh::RNOHGeneratedPackage>(context));',
				'packages.push_back(std::make_shared<rnoh::RNOHGeneratedPackage>(context));\n'
				+ '  packages.push_back(std::make_shared<rnoh::JoplinHarmonyCppPackage>(context));',
			);

		return mod;
	});

	// The generated `rnoh_codegen/generated` directory is wiped by
	// `react-native codegen-harmony` on every build, so the C++ sources live in
	// `entry/src/main/cpp/joplin` and are compiled through an explicit CMake
	// source list entry instead of the generated-dir glob.
	config = withCMakeLists(config, (mod) => {
		const source = mod.modResults;
		if (typeof source !== 'string' || source.includes('JoplinHarmonyCppPackage.cpp')) {
			return mod;
		}

		mod.modResults = source.replace(
			'  "./PackageProvider.cpp"',
			'  "./PackageProvider.cpp"\n'
			+ '  "${CMAKE_CURRENT_SOURCE_DIR}/joplin/RNCClipboardSpec.cpp"\n'
			+ '  "${CMAKE_CURRENT_SOURCE_DIR}/joplin/RNCNetInfoSpec.cpp"\n'
			+ '  "${CMAKE_CURRENT_SOURCE_DIR}/joplin/RNCGeolocationSpec.cpp"\n'
			+ '  "${CMAKE_CURRENT_SOURCE_DIR}/joplin/RNGetRandomValuesSpec.cpp"\n'
			+ '  "${CMAKE_CURRENT_SOURCE_DIR}/joplin/JoplinDocumentPickerSpec.cpp"\n'
			+ '  "${CMAKE_CURRENT_SOURCE_DIR}/joplin/JoplinCryptoSpec.cpp"\n'
			+ '  "${CMAKE_CURRENT_SOURCE_DIR}/joplin/JoplinRsaSpec.cpp"\n'
			+ '  "${CMAKE_CURRENT_SOURCE_DIR}/joplin/JoplinWebDavSpec.cpp"\n'
			+ '  "${CMAKE_CURRENT_SOURCE_DIR}/joplin/JoplinPermissionsSpec.cpp"\n'
			+ '  "${CMAKE_CURRENT_SOURCE_DIR}/joplin/JoplinHarmonyCppPackage.cpp"',
		);

		return mod;
	});

	return config;
};
