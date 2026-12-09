// HarmonyOS (RNOH) has no react-native-version-info native module, so read the
// version from the static app/package manifests instead. Metro resolves this
// file over rnVersionInfo.ts on the harmony platform.
const packageJson = require('../package.json');
const appJson = require('../app.json');

const versionInfo = {
	appVersion: packageJson.version,
	buildVersion: `${appJson.harmony.versionCode}`,
	bundleIdentifier: appJson.harmony.bundleName,
};

export default versionInfo;
