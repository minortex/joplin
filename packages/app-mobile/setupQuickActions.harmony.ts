import { Dispatch } from 'redux';
import Logger from '@joplin/utils/Logger';

const logger = Logger.create('setupQuickActions');

// HarmonyOS (RNOH) has no react-native-quick-actions implementation. This
// platform-specific module exists so the bundler never pulls the native-only
// package (which only ships index.ios.js/index.android.js) into the harmony
// dependency graph. Metro prefers `setupQuickActions.harmony.ts` over
// `setupQuickActions.ts` on the harmony platform.
export default async (_dispatch: Dispatch): Promise<null> => {
	logger.info('QuickActions unsupported on HarmonyOS');
	return null;
};
