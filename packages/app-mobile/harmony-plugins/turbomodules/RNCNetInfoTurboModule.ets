/*
 * ArkTS implementation of the `RNCNetInfo` TurboModule, backed by the
 * HarmonyOS network connection API (@ohos.net.connection).
 *
 * `@react-native-community/netinfo` resolves its native module with
 * `TurboModuleRegistry.getEnforcing('RNCNetInfo')`, so it must be registered by
 * name. This class implements the method bodies; the paired C++ half
 * (RNCNetInfoSpec.*) exposes the method names to JS.
 *
 * NetInfo only needs a coarse connectivity state on Joplin (it just tracks
 * whether the current connection is "expensive"/cellular), so this module
 * reports the default network's bearer type and whether it is metered.
 */
import { UITurboModule } from '@rnoh/react-native-openharmony';
import { connection } from '@kit.NetworkKit';

interface NetInfoConnectedDetails {
	isConnectionExpensive: boolean;
	cellularGeneration: string | null;
	carrier: string | null;
}

interface NetInfoState {
	type: string;
	isConnected: boolean;
	isInternetReachable: boolean | null;
	details: NetInfoConnectedDetails | null;
}

function bearerTypeToName(bearerType: connection.NetBearType): string {
	switch (bearerType) {
		case connection.NetBearType.BEARER_CELLULAR:
			return 'cellular';
		case connection.NetBearType.BEARER_WIFI:
			return 'wifi';
		case connection.NetBearType.BEARER_BLUETOOTH:
			return 'bluetooth';
		case connection.NetBearType.BEARER_ETHERNET:
			return 'ethernet';
		case connection.NetBearType.BEARER_VPN:
			return 'vpn';
		default:
			return 'other';
	}
}

export class RNCNetInfoTurboModule extends UITurboModule {
	static readonly NAME: string = 'RNCNetInfo';
	private static readonly EVENT_NAME: string = 'netInfo.networkStatusDidChange';

	private hasListener: boolean = false;
	private netConnection: connection.NetConnection | null = null;

	private toState(): NetInfoState {
		try {
			const handle = connection.getDefaultNetSync();
			if (handle === undefined || handle.netId === 0) {
				return {
					type: 'none',
					isConnected: false,
					isInternetReachable: false,
					details: null,
				};
			}

			const capabilities = connection.getNetCapabilitiesSync(handle);
			const bearerType = capabilities.bearerTypes.length > 0 ? capabilities.bearerTypes[0] : undefined;
			const type = bearerType !== undefined ? bearerTypeToName(bearerType) : 'other';
			const isCellular = bearerType === connection.NetBearType.BEARER_CELLULAR;

			return {
				type: type,
				isConnected: true,
				isInternetReachable: true,
				details: {
					isConnectionExpensive: isCellular,
					cellularGeneration: null,
					carrier: null,
				},
			};
		} catch (error) {
			return {
				type: 'unknown',
				isConnected: false,
				isInternetReachable: null,
				details: null,
			};
		}
	}

	configure(_config: Object): void {
		// Joplin only uses the native reachability state; nothing to configure.
	}

	async getCurrentState(_requestedInterface?: string): Promise<NetInfoState> {
		return this.toState();
	}

	addListener(_eventName: string): void {
		if (this.hasListener) {
			return;
		}
		this.hasListener = true;
		this.netConnection = connection.createNetConnection();
		this.netConnection.on('netCapabilitiesChange', () => this.emitState());
		this.netConnection.on('netLost', () => this.emitState());
		this.netConnection.on('netUnavailable', () => this.emitState());
		this.netConnection.register((error) => {
			if (!error) {
				this.emitState();
			}
		});
	}

	removeListeners(_count: number): void {
		this.teardown();
	}

	private emitState(): void {
		this.ctx.rnInstance.emitDeviceEvent(RNCNetInfoTurboModule.EVENT_NAME, this.toState());
	}

	private teardown(): void {
		if (this.netConnection !== null) {
			this.netConnection.unregister((_error) => {
			});
			this.netConnection = null;
		}
		this.hasListener = false;
	}

	__onDestroy__(): void {
		this.teardown();
	}
}
