import Logger from '@joplin/utils/Logger';

import { Platform, PermissionsAndroid, Permission, TurboModuleRegistry } from 'react-native';
import { isHarmony } from './platform';
const logger = Logger.create('checkPermissions');

// RNOH doesn't ship `PermissionsAndroid`, so on HarmonyOS the module-level
// references below must not touch it. These constants mirror
// `PermissionsAndroid.RESULTS` and stay the public return values.
export const GRANTED = 'granted';
export const DENIED = 'denied';
export const NEVER_ASK_AGAIN = 'never_ask_again';

interface JoplinPermissionsModule {
	check(permission: string): Promise<boolean>;
	request(permission: string): Promise<string>;
	requestMultiple(permissions: string[]): Promise<Record<string, string>>;
}

const harmonyPermissions = () => TurboModuleRegistry.get('JoplinPermissions') as unknown as JoplinPermissionsModule | null;

// Maps the Android permission a call site happens to name to the HarmonyOS
// permission(s) that actually grant it. HarmonyOS split location into a coarse
// (APPROXIMATELY_LOCATION) and a precise (LOCATION) permission, and requesting
// the precise one requires the coarse one to be granted as well.
const harmonyPermissionMap: Record<string, string[]> = {
	'android.permission.ACCESS_FINE_LOCATION': ['ohos.permission.APPROXIMATELY_LOCATION', 'ohos.permission.LOCATION'],
	'android.permission.ACCESS_COARSE_LOCATION': ['ohos.permission.APPROXIMATELY_LOCATION'],
};

const toHarmonyPermissions = (permission: Permission): string[] => harmonyPermissionMap[permission] ?? [permission];

type Rationale = {
	title: string;
	message: string;
	buttonPositive: string;
	buttonNegative?: string;
	buttonNeutral?: string;
};

interface Options {
	rationale?: Rationale;
	onRequestConfirmation?: ()=> Promise<boolean>;
}

export default async (permissions: Permission, { rationale, onRequestConfirmation }: Options = {}) => {
	if (isHarmony()) {
		const module = harmonyPermissions();
		if (!module) throw new Error('JoplinPermissions TurboModule is not available');

		const harmonyNames = toHarmonyPermissions(permissions);
		const checks = await Promise.all(harmonyNames.map(name => module.check(name)));
		const granted = checks.every(value => value);
		logger.info('Checked HarmonyOS permissions:', harmonyNames, granted);
		if (granted) {
			return GRANTED;
		} else {
			if (onRequestConfirmation && !await onRequestConfirmation()) {
				return NEVER_ASK_AGAIN;
			}

			const results = await module.requestMultiple(harmonyNames);
			logger.info('Requested HarmonyOS permissions:', results);
			const values = harmonyNames.map(name => results[name]);
			if (values.every(value => value === GRANTED)) {
				return GRANTED;
			}
			if (values.some(value => value === NEVER_ASK_AGAIN)) {
				return NEVER_ASK_AGAIN;
			}
			return DENIED;
		}
	}

	// On iOS, permissions are prompted for by the system, so here we assume it's granted.
	if (Platform.OS !== 'android') return PermissionsAndroid.RESULTS.GRANTED;

	const granted = await PermissionsAndroid.check(permissions);
	logger.info('Checked permission:', granted);
	if (granted) {
		return PermissionsAndroid.RESULTS.GRANTED;
	} else {
		if (onRequestConfirmation && !await onRequestConfirmation()) {
			return PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN;
		}

		const result = await PermissionsAndroid.request(permissions, rationale);
		logger.info('Requested permission:', result);
		return result;
	}
};
