// HarmonyOS (RNOH) file picker backed by expo-document-picker.
//
// The default `pickDocument.ts` uses `@react-native-documents/picker`, which has
// no HarmonyOS support: its `types` table has no `harmony` entry and its
// `RNDocumentPicker` TurboModule is never registered. Metro resolves this file
// over `pickDocument.ts` on the harmony platform.
//
// `@expo-harmony/expo-document-picker` implements the Expo module in ArkTS on
// top of `@ohos.file.picker`; `copyToCacheDirectory` returns a `file://` URI in
// the app cache directory, which the RNFS-based fs driver can read.
import { getDocumentAsync } from 'expo-document-picker';
import Logger from '@joplin/utils/Logger';

const logger = Logger.create('pickDocument');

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
	try {
		const result = await getDocumentAsync({ multiple, copyToCacheDirectory: true });
		if (result.canceled || !result.assets) return [];

		return result.assets.map(asset => ({
			type: asset.mimeType ?? '',
			mime: asset.mimeType ?? '',
			uri: asset.uri,
			fileName: asset.name,
		}));
	} catch (error) {
		// Cancelling is reported as `{ canceled: true }`; reaching here means the
		// picker failed.
		logger.warn('Document picker failed', error);
		throw error;
	}
};

export default pickDocument;
