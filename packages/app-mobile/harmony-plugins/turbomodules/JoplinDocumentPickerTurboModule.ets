/*
 * ArkTS implementation of a `JoplinDocumentPicker` TurboModule, backed by the
 * HarmonyOS system document picker (@ohos.file.picker).
 *
 * Joplin's file import/attach flow uses `@react-native-documents/picker`, which
 * has no HarmonyOS support: its `types` table is keyed by `Platform.OS` and has
 * no `harmony` entry, so `pick()` throws
 * "Cannot read property 'allFiles' of undefined", and its `RNDocumentPicker`
 * TurboModule is never registered. `utils/pickDocument.harmony.ts` resolves
 * this module instead on HarmonyOS.
 *
 * The picker returns `file://docs/...` URIs that the JS filesystem layer cannot
 * read directly, so each selected file is copied into the app's cache directory
 * and the sandbox path is returned.
 *
 * See docs/harmony-poc.md.
 */
import { UITurboModule } from '@rnoh/react-native-openharmony';
import picker from '@ohos.file.picker';
import fs from '@ohos.file.fs';
import util from '@ohos.util';

export interface PickedFile {
	uri: string;
	name: string;
}

export class JoplinDocumentPickerTurboModule extends UITurboModule {
	static readonly NAME: string = 'JoplinDocumentPicker';

	async pick(multiple: boolean): Promise<PickedFile[]> {
		const context = this.ctx.uiAbilityContext;
		const documentPicker = new picker.DocumentViewPicker(context);
		const options = new picker.DocumentSelectOptions();
		options.maxSelectNumber = multiple ? 100 : 1;

		const uris = await documentPicker.select(options);
		const result: PickedFile[] = [];
		for (const uri of uris) {
			const name = decodeURIComponent(uri.substring(uri.lastIndexOf('/') + 1));
			const destPath = `${context.cacheDir}/${util.generateRandomUUID()}-${name}`;
			// fs.copy() only accepts URI arguments; the destination here is a plain
			// sandbox path, so copy through file descriptors instead.
			const source = fs.openSync(uri, fs.OpenMode.READ_ONLY);
			const destination = fs.openSync(destPath, fs.OpenMode.READ_WRITE | fs.OpenMode.CREATE);
			fs.copyFileSync(source.fd, destination.fd);
			fs.closeSync(source);
			fs.closeSync(destination);
			result.push({ uri: destPath, name });
		}
		return result;
	}
}
