import { Platform } from 'react-native';
import { MobilePlatform } from '@joplin/lib/shim';

// React Native for OpenHarmony (RNOH) reports its platform as "harmony".
// The value can also surface as "ohos" in some RNOH versions, so normalise
// both spellings to the canonical MobilePlatform.Harmony value.
export const isHarmony = () => {
	const os = Platform.OS as string;
	return os === 'harmony' || os === 'ohos';
};

export const mobilePlatformFromPlatformOs = (): MobilePlatform => {
	if (isHarmony()) return MobilePlatform.Harmony;

	const os = Platform.OS as string;
	const known: Record<string, MobilePlatform> = {
		android: MobilePlatform.Android,
		ios: MobilePlatform.Ios,
		web: MobilePlatform.Web,
	};
	return known[os] ?? MobilePlatform.None;
};
