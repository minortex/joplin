/*
 * ArkTS implementation of the `JoplinFileOpener` TurboModule.
 *
 * `react-native-file-viewer` has no HarmonyOS implementation, so
 * `commands/util/showResource.harmony.ts` sends the sandbox path and MIME type
 * here instead. The module starts the system viewer with an `ohos.want.action.viewData`
 * Want and an app file URI (`file://<bundleName>/<path>`), which is the same URI
 * shape the share sheet accepts, plus a read-permission flag so the receiving
 * ability can open the file.
 *
 * The paired C++ half (JoplinFileOpenerSpec.*) exposes `openFile` to JS.
 */
import { UITurboModule } from '@rnoh/react-native-openharmony';
import { common, wantConstant, Want } from '@kit.AbilityKit';

export class JoplinFileOpenerTurboModule extends UITurboModule {
	static readonly NAME: string = 'JoplinFileOpener';

	async openFile(filePath: string, mimeType: string): Promise<void> {
		const context = this.ctx.uiAbilityContext as common.UIAbilityContext;
		const bundleName = context.abilityInfo.bundleName;
		const uri = filePath.startsWith('file://') ? filePath : `file://${bundleName}${filePath}`;

		const want: Want = {
			action: 'ohos.want.action.viewData',
			uri,
			flags: wantConstant.Flags.FLAG_AUTH_READ_URI_PERMISSION,
		};
		if (mimeType) {
			want.type = mimeType;
		}

		await context.startAbility(want);
	}
}
