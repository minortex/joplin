// Keep generated Hvigor fixes stable across prebuild.
const {
	withProjectBuildProfile,
	withRootHvigor,
} = require('@expo-harmony/config-plugins');

const EXPORT_EMBED_JSON = ', ProjectRoot, \'--json\'';
const EXPORT_EMBED = ', ProjectRoot';
const RUNTIME_PUBLISH = '      publishHarmonyNativeRuntime(ProjectRoot, buildMode === \'release\' ? \'release\' : \'debug\');\n';

module.exports = function withJoplinHarmonyBuild(config) {
	config = withProjectBuildProfile(config, (mod) => {
		const products = mod.modResults.app?.products;

		for (const product of Array.isArray(products) ? products : []) {
			delete product.signingConfig;
		}

		return mod;
	});

	return withRootHvigor(config, (mod) => {
		mod.modResults = mod.modResults
			.replace(EXPORT_EMBED_JSON, EXPORT_EMBED)
			.replace(RUNTIME_PUBLISH, '');

		return mod;
	});
};
