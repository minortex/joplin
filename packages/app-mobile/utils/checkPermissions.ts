import Logger from '@joplin/utils/Logger';

import { Platform, PermissionsAndroid, Permission } from 'react-native';
import { isHarmony } from './platform';
const logger = Logger.create('checkPermissions');

// RNOH doesn't ship `PermissionsAndroid`, so on HarmonyOS the module-level
// references below must not touch it. These constants mirror
// `PermissionsAndroid.RESULTS` and stay the public return values.
export const GRANTED = 'granted';
export const DENIED = 'denied';
export const NEVER_ASK_AGAIN = 'never_ask_again';

// The HarmonyOS port adds these to react-native-permissions, but TypeScript
// resolves the upstream package's types, which don't declare them.
type HarmonyPermission = 'ohos.permission.LOCATION' | 'ohos.permission.APPROXIMATELY_LOCATION';
type HarmonyStatusMap = Record<HarmonyPermission, string>;

const HARMONY_LOCATION: HarmonyPermission = 'ohos.permission.LOCATION';
const HARMONY_APPROXIMATELY_LOCATION: HarmonyPermission = 'ohos.permission.APPROXIMATELY_LOCATION';

interface HarmonyPermissionsModule {
	checkMultiple: (permissions: HarmonyPermission[])=> Promise<HarmonyStatusMap>;
	requestMultiple: (permissions: HarmonyPermission[])=> Promise<HarmonyStatusMap>;
	RESULTS: { GRANTED: string; BLOCKED: string };
}

// Loaded lazily: react-native-permissions resolves its native TurboModule at
// import time, which breaks Jest and platforms that never call it.
const harmonyPermissions = (): HarmonyPermissionsModule => {
	// eslint-disable-next-line @typescript-eslint/no-var-requires
	return require('react-native-permissions');
};

// Maps the Android permission a call site happens to name to the HarmonyOS
// permission(s) that actually grant it. HarmonyOS split location into a coarse
// (APPROXIMATELY_LOCATION) and a precise (LOCATION) permission, and requesting
// the precise one requires the coarse one to be granted as well.
const harmonyPermissionMap: Record<string, HarmonyPermission[]> = {
	'android.permission.ACCESS_FINE_LOCATION': [HARMONY_APPROXIMATELY_LOCATION, HARMONY_LOCATION],
	'android.permission.ACCESS_COARSE_LOCATION': [HARMONY_APPROXIMATELY_LOCATION],
};

const toHarmonyPermissions = (permission: Permission): HarmonyPermission[] => harmonyPermissionMap[permission] ?? [permission as unknown as HarmonyPermission];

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
		const { checkMultiple, requestMultiple, RESULTS } = harmonyPermissions();
		const harmonyNames = toHarmonyPermissions(permissions);
		const checks = await checkMultiple(harmonyNames);
		const granted = harmonyNames.every(name => checks[name] === RESULTS.GRANTED);
		logger.info('Checked HarmonyOS permissions:', harmonyNames, granted);
		if (granted) {
			return GRANTED;
		}

		if (onRequestConfirmation && !await onRequestConfirmation()) {
			return NEVER_ASK_AGAIN;
		}

		const results = await requestMultiple(harmonyNames);
		logger.info('Requested HarmonyOS permissions:', results);
		const values = harmonyNames.map(name => results[name]);
		if (values.every(value => value === RESULTS.GRANTED)) {
			return GRANTED;
		}
		if (values.some(value => value === RESULTS.BLOCKED)) {
			return NEVER_ASK_AGAIN;
		}
		return DENIED;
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
