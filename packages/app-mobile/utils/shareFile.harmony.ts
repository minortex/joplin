import Logger from '@joplin/utils/Logger';

const logger = Logger.create('shareFile');

// HarmonyOS (RNOH) has no react-native-share native module. Importing it
// eagerly would call TurboModuleRegistry.getEnforcing('RNShare') at module load
// and crash the JS runtime, so this platform-specific module exists to keep the
// package out of the harmony dependency graph entirely. Metro prefers
// `shareFile.harmony.ts` over `shareFile.ts` on the harmony platform.
const shareFile = async (_path: string, _mime: string) => {
	logger.info('File sharing is not yet supported on HarmonyOS');
};

export default shareFile;
