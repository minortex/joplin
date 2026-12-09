/*
 * RNOH package that registers Joplin's HarmonyOS TurboModule implementations.
 *
 * This package is injected into the generated (CNG) HarmonyOS project by
 * harmony-plugins/withJoplinHarmonyTurboModules.js via `withArkTSPackageProvider`
 * and `withHarmonyGeneratedFiles`, so the generated `harmony/` directory stays
 * disposable.
 *
 * Registering a TurboModule here lets stock JS packages that call
 * `TurboModuleRegistry.getEnforcing('<name>')` work unchanged on HarmonyOS,
 * which is the recommended approach for missing native modules (see
 * docs/ohos_react_native/docs/zh-cn/02-开发/02-开发指南/TurboModule.md). Prefer
 * this over per-module `.harmony.ts` shims when the library's JS entry loads
 * fine on HarmonyOS and only the native side is missing.
 */
import {
	RNOHPackage,
	UITurboModule,
	UITurboModuleContext,
} from '@rnoh/react-native-openharmony';
import { RNCClipboardTurboModule } from './RNCClipboardTurboModule';
import { RNCNetInfoTurboModule } from './RNCNetInfoTurboModule';
import { RNCGeolocationTurboModule } from './RNCGeolocationTurboModule';
import { RNGetRandomValuesTurboModule } from './RNGetRandomValuesTurboModule';
import { JoplinDocumentPickerTurboModule } from './JoplinDocumentPickerTurboModule';
import { JoplinCryptoTurboModule } from './JoplinCryptoTurboModule';
import { JoplinRsaTurboModule } from './JoplinRsaTurboModule';
import { JoplinWebDavTurboModule } from './JoplinWebDavTurboModule';
import { JoplinPermissionsTurboModule } from './JoplinPermissionsTurboModule';

export class JoplinHarmonyPackage extends RNOHPackage {
	override getUITurboModuleFactoryByNameMap(): Map<string, (ctx: UITurboModuleContext) => UITurboModule | null> {
		return new Map<string, (ctx: UITurboModuleContext) => UITurboModule>()
			.set(RNCClipboardTurboModule.NAME, (ctx) => new RNCClipboardTurboModule(ctx))
			.set(RNCNetInfoTurboModule.NAME, (ctx) => new RNCNetInfoTurboModule(ctx))
			.set(RNCGeolocationTurboModule.NAME, (ctx) => new RNCGeolocationTurboModule(ctx))
			.set(RNGetRandomValuesTurboModule.NAME, (ctx) => new RNGetRandomValuesTurboModule(ctx))
			.set(JoplinDocumentPickerTurboModule.NAME, (ctx) => new JoplinDocumentPickerTurboModule(ctx))
			.set(JoplinCryptoTurboModule.NAME, (ctx) => new JoplinCryptoTurboModule(ctx))
			.set(JoplinRsaTurboModule.NAME, (ctx) => new JoplinRsaTurboModule(ctx))
			.set(JoplinWebDavTurboModule.NAME, (ctx) => new JoplinWebDavTurboModule(ctx))
			.set(JoplinPermissionsTurboModule.NAME, (ctx) => new JoplinPermissionsTurboModule(ctx));
	}

	override getDebugName(): string {
		return '@joplin/harmony';
	}
}
