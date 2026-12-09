/*
 * ArkTS implementation of the `RNCClipboard` TurboModule, backed by the
 * HarmonyOS system pasteboard (@ohos.pasteboard).
 *
 * `@react-native-clipboard/clipboard` resolves its native module with
 * `TurboModuleRegistry.getEnforcing('RNCClipboard')`, which throws at import
 * time when no native module by that name is registered. RNOH registers
 * TurboModules by name and dispatches JS calls to ArkTS methods with the same
 * name, so providing this class (see JoplinHarmonyPackage.ets) makes the stock
 * JS package work unchanged on HarmonyOS, with no `.harmony.ts` shim needed.
 *
 * See docs/harmony-poc.md and docs/ohos_react_native/docs/zh-cn/02-开发/02-开发指南/TurboModule.md.
 */
import { UITurboModule } from '@rnoh/react-native-openharmony';
import pasteboard from '@ohos.pasteboard';

export class RNCClipboardTurboModule extends UITurboModule {
	static readonly NAME: string = 'RNCClipboard';

	private getPasteboard(): pasteboard.SystemPasteboard {
		return pasteboard.getSystemPasteboard();
	}

	async getString(): Promise<string> {
		try {
			const data = await this.getPasteboard().getData();
			return data.getPrimaryText() ?? '';
		} catch (error) {
			return '';
		}
	}

	setString(content: string): void {
		this.getPasteboard().setData(pasteboard.createPlainTextData(content));
	}

	async hasString(): Promise<boolean> {
		try {
			const data = await this.getPasteboard().getData();
			return !!data.getPrimaryText();
		} catch (error) {
			return false;
		}
	}

	// Joplin only reads/writes plain text. The remaining methods exist so that
	// the full `@react-native-clipboard/clipboard` spec resolves without errors;
	// image/string-array clipboard access is not supported by this module yet.
	getStrings(): Promise<string[]> {
		return Promise.resolve([]);
	}

	setStrings(_content: string[]): void {
	}

	getImagePNG(): Promise<string> {
		return Promise.resolve('');
	}

	getImageJPG(): Promise<string> {
		return Promise.resolve('');
	}

	setImage(_content: string): Promise<void> {
		return Promise.resolve();
	}

	getImage(): Promise<string> {
		return Promise.resolve('');
	}

	hasImage(): Promise<boolean> {
		return Promise.resolve(false);
	}

	// These iOS-only probes exist in the JS spec (and the paired C++ methodMap)
	// even though the JS wrapper skips them on non-iOS platforms; providing
	// them keeps the ArkTS class in sync with the registered spec.
	hasURL(): Promise<boolean> {
		return Promise.resolve(false);
	}

	hasNumber(): Promise<boolean> {
		return Promise.resolve(false);
	}

	hasWebURL(): Promise<boolean> {
		return Promise.resolve(false);
	}

	// NativeEventEmitter subscribes with addListener/removeListeners, and the
	// package toggles a native listener via setListener/removeListener.
	addListener(_eventName: string): void {
	}

	removeListeners(_count: number): void {
	}

	setListener(): void {
	}

	removeListener(): void {
	}
}
