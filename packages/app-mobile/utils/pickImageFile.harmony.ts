// HarmonyOS image picker backed by expo-document-picker.
//
// The default `pickImageFile.ts` uses `react-native-image-picker`, which has no
// HarmonyOS support. Metro resolves this file over `pickImageFile.ts` on the
// harmony platform. `getDocumentAsync` with `copyToCacheDirectory` returns a
// `file://` URI in the app cache directory that the RNFS-based fs driver can
// read.
import { getDocumentAsync } from 'expo-document-picker';
import { _ } from '@joplin/lib/locale';

interface NativeImage {
	type: string;
	fileName: string;
	uri: string;
}

const pickImageFile = async (): Promise<NativeImage|null> => {
	const result = await getDocumentAsync({
		type: ['image/*'],
		multiple: false,
		copyToCacheDirectory: true,
	});
	if (result.canceled || !result.assets?.length) return null;

	const [asset] = result.assets;
	if (!asset?.uri) throw new Error(_('No image was selected'));

	return { type: asset.mimeType ?? '', fileName: asset.name, uri: asset.uri };
};

export default pickImageFile;
