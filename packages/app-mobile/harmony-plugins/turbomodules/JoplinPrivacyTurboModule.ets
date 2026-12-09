/*
 * ArkTS implementation of the `JoplinPrivacy` TurboModule.
 *
 * The app uses the AGC standardized privacy statement hosting service, so the
 * system shows the first-launch privacy dialog and the app must not add a
 * second one. In-app privacy links still have to point at the statement the
 * system dialog shows, and the hosted URL can change without an app release,
 * so `getAppPrivacyMgmtInfo()` is queried at runtime instead of hard-coding it.
 *
 * The paired C++ half (JoplinPrivacySpec.*) exposes
 * `getPrivacyStatementUrl` to JS.
 */
import { UITurboModule } from '@rnoh/react-native-openharmony';
import { privacyManager } from '@kit.AppGalleryKit';

export class JoplinPrivacyTurboModule extends UITurboModule {
	static readonly NAME: string = 'JoplinPrivacy';

	async getPrivacyStatementUrl(): Promise<string> {
		const info = privacyManager.getAppPrivacyMgmtInfo();
		const link = info.privacyInfo.find((item: privacyManager.AppPrivacyLink) => {
			return item.type === privacyManager.AppPrivacyLinkType.PRIVACY_STATEMENT_LINK;
		});
		if (!link || !link.url) {
			throw new Error('The hosted privacy statement URL is not available');
		}
		return link.url;
	}
}
