import shim from '@joplin/lib/shim';
import { PackageInfo } from '@joplin/lib/versionInfo';
import RnVersionInfo from './rnVersionInfo';
const basePackageInfo = require('../packageInfo.js');

const getPackageInfo = (): PackageInfo => {
	const version = shim.appVersion();
	return {
		...basePackageInfo,

		// Android, iOS, and Web have independent versions -- fetch this
		// information at runtime:
		name: 'Joplin Mobile',
		version,
		build: {
			appId: RnVersionInfo.bundleIdentifier,
		},
	};
};

export default getPackageInfo;
