/*
 * ArkTS implementation of the `RNCGeolocation` TurboModule, backed by the
 * HarmonyOS location API (@ohos.geoLocationManager).
 *
 * `@react-native-community/geolocation` resolves its native module with
 * `TurboModuleRegistry.getEnforcing('RNCGeolocation')`. This class implements
 * the method bodies; the paired C++ half (RNCGeolocationSpec.*) exposes the
 * method names to JS.
 *
 * The JS wrapper calls `getCurrentPosition(options, success, error)` and
 * `startObserving(options)`; the events are delivered through the
 * `geolocationDidChange` / `geolocationError` device events that the package's
 * NativeEventEmitter subscribes to.
 */
import { UITurboModule } from '@rnoh/react-native-openharmony';
import { geoLocationManager } from '@kit.LocationKit';

interface GeolocationCoords {
	latitude: number;
	longitude: number;
	altitude: number | null;
	accuracy: number;
	altitudeAccuracy: number | null;
	heading: number | null;
	speed: number | null;
}

interface GeolocationPosition {
	coords: GeolocationCoords;
	timestamp: number;
}

interface GeolocationError {
	code: number;
	message: string;
	PERMISSION_DENIED: number;
	POSITION_UNAVAILABLE: number;
	TIMEOUT: number;
}

const POSITION_UNAVAILABLE = 2;

function toPosition(location: geoLocationManager.Location): GeolocationPosition {
	return {
		coords: {
			latitude: location.latitude,
			longitude: location.longitude,
			altitude: location.altitude,
			accuracy: location.accuracy,
			altitudeAccuracy: null,
			heading: location.direction,
			speed: location.speed,
		},
		timestamp: location.timeStamp,
	};
}

function positionUnavailableError(message: string): GeolocationError {
	return {
		code: POSITION_UNAVAILABLE,
		message: message,
		PERMISSION_DENIED: 1,
		POSITION_UNAVAILABLE: POSITION_UNAVAILABLE,
		TIMEOUT: 3,
	};
}

export class RNCGeolocationTurboModule extends UITurboModule {
	static readonly NAME: string = 'RNCGeolocation';
	private static readonly EVENT_CHANGE: string = 'geolocationDidChange';
	private static readonly EVENT_ERROR: string = 'geolocationError';

	private watching: boolean = false;
	private locationChangeCallback: ((location: geoLocationManager.Location) => void) | null = null;

	setConfiguration(_config: Object): void {
		// Joplin relies on the platform default configuration.
	}

	requestAuthorization(_success: () => void, error: (error: GeolocationError) => void): void {
		// Permissions are declared in module.json5 and requested by the OS on
		// first use; report unavailable rather than throwing so the JS wrapper
		// can fall back gracefully.
		error(positionUnavailableError('Location authorization is handled by the system.'));
	}

	getCurrentPosition(
		_options: Object,
		position: (position: GeolocationPosition) => void,
		error: (error: GeolocationError) => void,
	): void {
		geoLocationManager.getCurrentLocation()
			.then((location) => position(toPosition(location)))
			.catch((cause: Error) => error(positionUnavailableError(cause.message)));
	}

	startObserving(_options: Object): void {
		if (this.watching) {
			return;
		}
		this.watching = true;
		const request: geoLocationManager.LocationRequest = {
			priority: geoLocationManager.LocationRequestPriority.ACCURACY,
			scenario: geoLocationManager.LocationRequestScenario.UNSET,
			timeInterval: 1,
			distanceInterval: 0,
			maxAccuracy: 0,
		};
		this.locationChangeCallback = (location: geoLocationManager.Location) => {
			this.ctx.rnInstance.emitDeviceEvent(
				RNCGeolocationTurboModule.EVENT_CHANGE,
				toPosition(location),
			);
		};
		geoLocationManager.on('locationChange', request, this.locationChangeCallback);
	}

	stopObserving(): void {
		if (this.locationChangeCallback !== null) {
			geoLocationManager.off('locationChange', this.locationChangeCallback);
			this.locationChangeCallback = null;
		}
		this.watching = false;
	}

	addListener(_eventName: string): void {
	}

	removeListeners(_count: number): void {
	}

	__onDestroy__(): void {
		this.stopObserving();
	}
}
