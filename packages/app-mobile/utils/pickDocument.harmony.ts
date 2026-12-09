// HarmonyOS (RNOH) file picker.
//
// The default `pickDocument.ts` uses `@react-native-documents/picker`, which
// has no HarmonyOS support: its `types` table is keyed by `Platform.OS` with no
// `harmony` entry (`pick()` throws "Cannot read property 'allFiles' of
// undefined") and its `RNDocumentPicker` TurboModule is never registered. Metro
// resolves this file over `pickDocument.ts` on the harmony platform.
//
// The `JoplinDocumentPicker` TurboModule (ArkTS, backed by @ohos.file.picker)
// opens the system document picker and copies each selected file into the app
// sandbox so the JS filesystem layer can read it.
import { TurboModuleRegistry } from 'react-native';
import Logger from '@joplin/utils/Logger';

const logger = Logger.create('pickDocument');

interface PickedFile {
	uri: string;
	name: string;
}

interface JoplinDocumentPickerModule {
	pick: (multiple: boolean)=> Promise<PickedFile[]>;
}

interface SelectedDocument {
	type: string;
	mime: string;
	uri: string;
	fileName: string;
}

interface Options {
	multiple?: boolean;
	preferCamera?: boolean;
}

const pickDocument = async ({ multiple = false }: Options = {}): Promise<SelectedDocument[]> => {
	const picker = TurboModuleRegistry.get('JoplinDocumentPicker') as JoplinDocumentPickerModule | null;
	if (!picker) {
		throw new Error('JoplinDocumentPicker TurboModule is not available');
	}

	try {
		const files = await picker.pick(multiple);
		return files.map(file => ({
			type: '',
			mime: '',
			uri: file.uri,
			fileName: file.name,
		}));
	} catch (error) {
		// The system picker rejects when the user cancels.
		logger.info('User cancelled the document picker', error);
		return [];
	}
};

export default pickDocument;
