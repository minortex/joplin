import { TurboModuleRegistry } from 'react-native';
import Logger from '@joplin/utils/Logger';
import { isHarmony } from './platform';

const logger = Logger.create('privacyPolicy');

// The app uses the AGC standardized privacy statement hosting service
// (标准化隐私声明托管服务): the system owns the first-launch privacy dialog, so
// the app must not implement its own. In-app links query the hosted statement
// through the JoplinPrivacy TurboModule; this URL is only the fallback when the
// privacy management service is unavailable, such as in local builds.
const hostedPrivacyPolicyUrl = 'https://agreement-drcn.hispace.dbankcloud.cn/index.html?lang=zh&agreementId=2100440056295594752';
const defaultPrivacyPolicyUrl = 'https://joplinapp.org/privacy/';

interface JoplinPrivacyModule {
	getPrivacyStatementUrl(): Promise<string>;
}

const getPrivacyPolicyUrl = async (): Promise<string> => {
	if (!isHarmony()) return defaultPrivacyPolicyUrl;

	try {
		const privacyModule = TurboModuleRegistry.get('JoplinPrivacy') as unknown as JoplinPrivacyModule | null;
		if (privacyModule) {
			const url = await privacyModule.getPrivacyStatementUrl();
			if (url) return url;
		}
	} catch (error) {
		logger.warn('Could not query the hosted privacy statement, using the fallback URL', error);
	}

	return hostedPrivacyPolicyUrl;
};

export default getPrivacyPolicyUrl;
