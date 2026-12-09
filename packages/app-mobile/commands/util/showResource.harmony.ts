// HarmonyOS (RNOH) replacement for showResource.ts.
//
// `react-native-file-viewer` only ships Android/iOS implementations, so the
// default module fails on HarmonyOS. The `JoplinFileOpener` TurboModule starts
// the system viewer with an `ohos.want.action.viewData` Want instead. If no
// ability can handle the type (or the viewer rejects the URI), fall back to the
// share sheet so the user can still pick an application.
import { TurboModuleRegistry } from 'react-native';
import Resource from '@joplin/lib/models/Resource';
import { ResourceEntity } from '@joplin/lib/services/database/types';
import Logger from '@joplin/utils/Logger';
import shareFile from '../../utils/shareFile';

interface JoplinFileOpenerModule {
	openFile(path: string, mimeType: string): Promise<void>;
}

const logger = Logger.create('showResource');

const showResource = async (item: ResourceEntity) => {
	const resourcePath = Resource.fullPath(item);
	const mimeType = item.mime || 'application/octet-stream';
	logger.info(`Opening resource: ${resourcePath} (${mimeType})`);

	try {
		const opener = TurboModuleRegistry.get('JoplinFileOpener') as unknown as JoplinFileOpenerModule;
		if (!opener) throw new Error('JoplinFileOpener is not available');
		await opener.openFile(resourcePath, mimeType);
	} catch (error) {
		logger.warn(`Could not open resource "${resourcePath}" with the system viewer, sharing it instead`, error);
		await shareFile(resourcePath, mimeType);
	}
};

export default showResource;
