// Config plugin: register Joplin's HarmonyOS TurboModules in the generated
// (CNG) HarmonyOS project.
//
// The `harmony/` directory is a prebuild artifact (git-ignored), so it must not
// be hand-edited. This plugin injects ArkTS sources through
// `withHarmonyGeneratedFiles` and mounts the resulting RNOHPackage into the
// generated `entry/src/main/ets/PackageProvider.ets` via
// `withArkTSPackageProvider`.
//
// This is the recommended way to fill in native modules that have no HarmonyOS
// implementation: RNOH only supports TurboModules, and it dispatches by name, so
// registering e.g. `RNCNetInfo` here makes the stock
// `@react-native-community/netinfo` package work without any JS shim.
// See docs/harmony-poc.md.
const path = require('path');
const fs = require('fs');
const {
	withArkTSPackageProvider,
	withCppPackageProvider,
	withCMakeLists,
	withHarmonyGeneratedFiles,
} = require('@expo-harmony/config-plugins');
const { requireString, replaceOnce } = require('./anchor');

const PLUGIN = 'withJoplinHarmonyTurboModules';
const PACKAGE_PROVIDER_FILE = 'entry/src/main/ets/PackageProvider.ets';
const CPP_PACKAGE_PROVIDER_FILE = 'entry/src/main/cpp/PackageProvider.cpp';
const CMAKE_FILE = 'entry/src/main/cpp/CMakeLists.txt';

const PACKAGE_IMPORT_ANCHOR = 'import { createRNOHPackages } from \'./RNOHPackagesFactory\';';
const PACKAGE_ARRAY_ANCHOR = '    ...createRNOHPackages(context),\n';
const CPP_INCLUDE_ANCHOR = '#include "rnoh_codegen/generated/RNOHGeneratedPackage.h"';
const CPP_PUSH_ANCHOR = 'packages.push_back(std::make_shared<rnoh::RNOHGeneratedPackage>(context));';
const CMAKE_ANCHOR = '  "./PackageProvider.cpp"';

const HARMONY_TURBOMODULES_DIR = 'entry/src/main/ets/joplin';
const HARMONY_CPP_DIR = 'entry/src/main/cpp/joplin';

module.exports = function withJoplinHarmonyTurboModules(config) {
	const files = {
		[`${HARMONY_TURBOMODULES_DIR}/JoplinHarmonyPackage.ets`]: {
			source: path.join(__dirname, 'turbomodules', 'JoplinHarmonyPackage.ets'),
		},
		[`${HARMONY_TURBOMODULES_DIR}/RNGetRandomValuesTurboModule.ets`]: {
			source: path.join(__dirname, 'turbomodules', 'RNGetRandomValuesTurboModule.ets'),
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
		// C++ half of the ArkTS TurboModules. RNOH only exposes the methods
		// listed in a C++ `ArkTSTurboModule`'s `methodMap_`; the ArkTS class
		// alone is not enough (the bridge reports "Couldn't find Turbo Module
		// on the ArkTs side ... CPP side?" otherwise).
		[`${HARMONY_CPP_DIR}/RNGetRandomValuesSpec.h`]: {
			source: path.join(__dirname, 'turbomodules', 'RNGetRandomValuesSpec.h'),
		},
		[`${HARMONY_CPP_DIR}/RNGetRandomValuesSpec.cpp`]: {
			source: path.join(__dirname, 'turbomodules', 'RNGetRandomValuesSpec.cpp'),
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
		[`${HARMONY_CPP_DIR}/JoplinHarmonyCppPackage.h`]: {
			source: path.join(__dirname, 'turbomodules', 'JoplinHarmonyCppPackage.h'),
		},
		[`${HARMONY_CPP_DIR}/JoplinHarmonyCppPackage.cpp`]: {
			source: path.join(__dirname, 'turbomodules', 'JoplinHarmonyCppPackage.cpp'),
		},
	};

	for (const [target, { source }] of Object.entries(files)) {
		if (!fs.existsSync(source)) {
			throw new Error(`[joplin-harmony] ${PLUGIN}: missing source for ${target}: ${source}. Add the file under harmony-plugins/turbomodules/ or remove the entry.`);
		}
	}

	config = withHarmonyGeneratedFiles(config, {
		owner: 'joplin-harmony-turbomodules',
		files,
	});

	config = withArkTSPackageProvider(config, (mod) => {
		const source = mod.modResults;
		requireString(source, { file: PACKAGE_PROVIDER_FILE, plugin: PLUGIN });
		if (source.includes('JoplinHarmonyPackage')) {
			return mod;
		}

		const withImport = replaceOnce(
			source,
			PACKAGE_IMPORT_ANCHOR,
			`${PACKAGE_IMPORT_ANCHOR}\nimport { JoplinHarmonyPackage } from './joplin/JoplinHarmonyPackage';`,
			{ file: PACKAGE_PROVIDER_FILE, plugin: PLUGIN },
		);
		mod.modResults = replaceOnce(
			withImport,
			PACKAGE_ARRAY_ANCHOR,
			`${PACKAGE_ARRAY_ANCHOR}    new JoplinHarmonyPackage(context),\n`,
			{ file: PACKAGE_PROVIDER_FILE, plugin: PLUGIN },
		);

		return mod;
	});

	config = withCppPackageProvider(config, (mod) => {
		const source = mod.modResults;
		requireString(source, { file: CPP_PACKAGE_PROVIDER_FILE, plugin: PLUGIN });
		if (source.includes('JoplinHarmonyCppPackage')) {
			return mod;
		}

		const withInclude = replaceOnce(
			source,
			CPP_INCLUDE_ANCHOR,
			`${CPP_INCLUDE_ANCHOR}\n#include "joplin/JoplinHarmonyCppPackage.h"`,
			{ file: CPP_PACKAGE_PROVIDER_FILE, plugin: PLUGIN },
		);
		mod.modResults = replaceOnce(
			withInclude,
			CPP_PUSH_ANCHOR,
			`${CPP_PUSH_ANCHOR}\n  packages.push_back(std::make_shared<rnoh::JoplinHarmonyCppPackage>(context));`,
			{ file: CPP_PACKAGE_PROVIDER_FILE, plugin: PLUGIN },
		);

		return mod;
	});

	// The generated `rnoh_codegen/generated` directory is wiped by
	// `react-native codegen-harmony` on every build, so the C++ sources live in
	// `entry/src/main/cpp/joplin` and are compiled through an explicit CMake
	// source list entry instead of the generated-dir glob.
	config = withCMakeLists(config, (mod) => {
		const source = mod.modResults;
		requireString(source, { file: CMAKE_FILE, plugin: PLUGIN });
		if (source.includes('JoplinHarmonyCppPackage.cpp')) {
			return mod;
		}

		mod.modResults = replaceOnce(
			source,
			CMAKE_ANCHOR,
			`${CMAKE_ANCHOR}\n`
			+ '  "${CMAKE_CURRENT_SOURCE_DIR}/joplin/RNGetRandomValuesSpec.cpp"\n'
			+ '  "${CMAKE_CURRENT_SOURCE_DIR}/joplin/JoplinCryptoSpec.cpp"\n'
			+ '  "${CMAKE_CURRENT_SOURCE_DIR}/joplin/JoplinRsaSpec.cpp"\n'
			+ '  "${CMAKE_CURRENT_SOURCE_DIR}/joplin/JoplinWebDavSpec.cpp"\n'
			+ '  "${CMAKE_CURRENT_SOURCE_DIR}/joplin/JoplinHarmonyCppPackage.cpp"',
			{ file: CMAKE_FILE, plugin: PLUGIN },
		);

		return mod;
	});

	return config;
};
