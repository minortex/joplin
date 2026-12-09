import Logger from '@joplin/utils/Logger';
import { Notification } from '@joplin/lib/models/Alarm';

// HarmonyOS (RNOH) has no implementation of @joplin/react-native-alarm-notification,
// so alarms/notifications are unsupported. This mirrors the web driver's
// no-op behaviour so that startup does not fail.

export default class AlarmServiceDriver {
	public constructor(logger: Logger) {
		logger.warn('WARNING: AlarmServiceDriver is not implemented on HarmonyOS');
	}

	public hasPersistentNotifications() {
		return false;
	}

	public notificationIsSet() {
		throw new Error('Available only for non-persistent alarms');
	}

	public setInAppNotificationHandler(_v: unknown) {
	}

	public async hasPermissions(_perm: unknown = null) {
		return false;
	}

	public async requestPermissions() {
		return false;
	}

	public async clearNotification(_id: number) {
	}

	public async scheduleNotification(_notification: Notification) {
	}
}
