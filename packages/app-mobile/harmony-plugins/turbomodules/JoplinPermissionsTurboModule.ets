/*
 * ArkTS implementation of the `JoplinPermissions` TurboModule, backed by the
 * HarmonyOS access-token manager (@ohos.abilityAccessCtrl).
 *
 * React Native's `PermissionsAndroid` only works when `Platform.OS` is
 * `android`; on HarmonyOS (RNOH) it warns and returns `false`/`denied` without
 * ever talking to the OS. Joplin's JS permission call sites (currently
 * `utils/checkPermissions.ts`) resolve this module instead on HarmonyOS.
 *
 * The JS side passes HarmonyOS permission names (e.g.
 * `ohos.permission.APPROXIMATELY_LOCATION`). User-grant permissions must also
 * be declared in `module.json5`; declaration alone is not enough, they need a
 * runtime request, which is what `request`/`requestMultiple` do.
 *
 * The result strings mirror `PermissionsAndroid.RESULTS` (`granted` /
 * `denied` / `never_ask_again`) so the JS call sites stay platform-agnostic.
 *
 * See docs/harmony-poc.md.
 */
import { UITurboModule } from '@rnoh/react-native-openharmony';
import { abilityAccessCtrl, bundleManager, common, Permissions } from '@kit.AbilityKit';

const RESULT_GRANTED = 'granted';
const RESULT_DENIED = 'denied';
const RESULT_NEVER_ASK_AGAIN = 'never_ask_again';

export class JoplinPermissionsTurboModule extends UITurboModule {
	static readonly NAME: string = 'JoplinPermissions';

	private readonly atManager = abilityAccessCtrl.createAtManager();

	private accessTokenId(): number {
		const flags = bundleManager.BundleFlag.GET_BUNDLE_INFO_WITH_APPLICATION;
		return bundleManager.getBundleInfoForSelfSync(flags).appInfo.accessTokenId;
	}

	private isGranted(permission: string): boolean {
		const status = this.atManager.checkAccessTokenSync(
			this.accessTokenId(),
			permission as Permissions,
		);
		return status === abilityAccessCtrl.GrantStatus.PERMISSION_GRANTED;
	}

	async check(permission: string): Promise<boolean> {
		return this.isGranted(permission);
	}

	async requestMultiple(permissions: string[]): Promise<Record<string, string>> {
		const context = this.ctx.uiAbilityContext as common.UIAbilityContext;
		const names = permissions as Permissions[];
		const result = await this.atManager.requestPermissionsFromUser(context, names);
		const granted: Record<string, string> = {};
		for (let i = 0; i < names.length; i++) {
			granted[names[i]] = this.toResult(result.authResults[i], result.dialogShownResults?.[i]);
		}
		return granted;
	}

	async request(permission: string): Promise<string> {
		const results = await this.requestMultiple([permission]);
		return results[permission];
	}

	private toResult(authResult: number, dialogShown: boolean | undefined): string {
		if (authResult === abilityAccessCtrl.GrantStatus.PERMISSION_GRANTED) {
			return RESULT_GRANTED;
		}
		// A denial with no dialog means the user previously chose "don't ask
		// again", which maps to PermissionsAndroid's NEVER_ASK_AGAIN.
		if (dialogShown === false) {
			return RESULT_NEVER_ASK_AGAIN;
		}
		return RESULT_DENIED;
	}
}
