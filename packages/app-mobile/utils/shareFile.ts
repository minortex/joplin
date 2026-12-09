import shim from '@joplin/lib/shim';
import { basename } from '@joplin/utils/path';
import Share from 'react-native-share';
import { isHarmony } from './platform';
import RnVersionInfo from './rnVersionInfo';

const shareFile = async (path: string, mime: string) => {
	if (shim.mobilePlatform() === 'web') {
		const downloadLink = document.createElement('a');

		const file = await shim.fsDriver().fileAtPath(path);
		const downloadUrl = URL.createObjectURL(file);
		downloadLink.href = downloadUrl;
		downloadLink.download = basename(path);

		document.body.appendChild(downloadLink);
		downloadLink.click();
		downloadLink.remove();

		// While it might be fine to revoke the object URL
		// immediately after download starts, it also might not be.
		// See https://stackoverflow.com/a/71164969
		shim.setTimeout(() => {
			URL.revokeObjectURL(downloadUrl);
		}, 10000);
	} else {
		// HarmonyOS only accepts an app file URI (file://<bundleName>/<path>) for
		// shared local files; a bare sandbox path is rejected as unpermissioned.
		const url = isHarmony()
			? `file://${RnVersionInfo.bundleIdentifier}${path}`
			: `file://${path.split('/').map(encodeURIComponent).join('/')}`;
		await Share.open({
			type: mime,
			filename: basename(path),
			url,
			failOnCancel: false,
		});
	}
};

export default shareFile;
