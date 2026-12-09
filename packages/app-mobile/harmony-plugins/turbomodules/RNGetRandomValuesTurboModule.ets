/*
 * ArkTS implementation of the `RNGetRandomValues` TurboModule, backed by the
 * HarmonyOS crypto framework (@ohos.security.cryptoFramework).
 *
 * `react-native-get-random-values` installs a `global.crypto.getRandomValues`
 * polyfill and resolves its native module with
 * `TurboModuleRegistry.getEnforcing('RNGetRandomValues')`; Joplin needs it for
 * `uuid.create()` during startup. This class implements the method body; the
 * paired C++ half (RNGetRandomValuesSpec.*) exposes the method name to JS.
 */
import { UITurboModule } from '@rnoh/react-native-openharmony';
import { cryptoFramework } from '@kit.CryptoArchitectureKit';
import { util } from '@kit.ArkTS';

export class RNGetRandomValuesTurboModule extends UITurboModule {
	static readonly NAME: string = 'RNGetRandomValues';

	private readonly base64 = new util.Base64Helper();

	getRandomBase64(byteLength: number): string {
		const random = cryptoFramework.createRandom();
		const blob = random.generateRandomSync(byteLength);
		return this.base64.encodeToStringSync(blob.data);
	}
}
