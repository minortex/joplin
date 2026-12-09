// Joplin's mobile app uses @react-native/babel-preset directly (rather than
// babel-preset-expo), so it misses the Expo logic that disables
// @babel/plugin-transform-runtime for prelude/script files. Metro injects
// `expo/virtual/streams.js` (a web-streams polyfill) as a prelude script for
// every non-web platform, including harmony; that script runs before Metro's
// module system exists, so a top-level `require("@babel/runtime/helpers/...")`
// throws `ReferenceError: Property 'require' doesn't exist`. Disable the
// runtime externalization for script sources only, matching babel-preset-expo.
// See docs/harmony-poc.md.
module.exports = api => {
	const metroSourceType = api.caller(caller => caller && caller.metroSourceType);
	return {
		presets: [
			['module:@react-native/babel-preset', {
				enableBabelRuntime: metroSourceType === 'script' ? false : undefined,
			}],
		],
	};
};
