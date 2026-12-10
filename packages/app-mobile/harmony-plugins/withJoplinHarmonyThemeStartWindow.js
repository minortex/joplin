// Makes the HarmonyOS start window (the splash shown while the app is
// launching) follow the system theme.
//
// @expo-harmony/prebuild-config only writes the light value of
// `expo_harmony_start_window_background`, so on a device using the dark theme
// the launch window stays white until the first React Native frame. This
// plugin adds the matching `resources/dark/element/color.json` entry.

const { withColors, HarmonyResources } = require('@expo-harmony/config-plugins');

const startWindowBackgroundColorName = 'expo_harmony_start_window_background';

// Same background the app uses in its dark theme.
const darkStartWindowBackground = '#1E1E1E';

module.exports = function withJoplinHarmonyThemeStartWindow(config) {
	return withColors(config, mod => {
		const darkResources = mod.modResults.entryDark ?? (mod.modResults.entryDark = {});

		HarmonyResources.setColor(darkResources, {
			name: startWindowBackgroundColorName,
			value: darkStartWindowBackground,
		});

		darkResources.color.sort((left, right) => left.name.localeCompare(right.name, 'en'));

		return mod;
	});
};
