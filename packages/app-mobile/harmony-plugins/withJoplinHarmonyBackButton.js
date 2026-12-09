// Config plugin: forward the HarmonyOS back gesture/button to React Native.
//
// RNOH's `RNAbility` never overrides the HarmonyOS `UIAbility.onBackPressed()`
// lifecycle callback, so a back press bypassed RN entirely: Joplin's JS
// `BackButtonService` (which closes the side menu, pops navigation, or exits)
// never ran, and the ability was moved straight to the background.
//
// RNOH expects the `@Entry` ArkUI page to intercept back presses and call
// `RNOHCoreContext.dispatchBackPress()`, which emits the RN
// `hardwareBackPress` device event. This plugin adds an `onBackPress()` page
// lifecycle method to the generated `pages/Index.ets` that does exactly that.
// (`UIAbility.onBackPressed()` is the wrong hook: returning `true` there just
// moves the ability to the background instead of consuming the back press.)
// See docs/harmony-poc.md.
const { withIndexPage } = require('@expo-harmony/config-plugins');

const STRUCT_ANCHOR = 'struct Index {';

const ON_BACK_PRESS = `
  onBackPress(): boolean {
    this.rnohCoreContext?.dispatchBackPress();
    return true;
  }
`;

module.exports = function withJoplinHarmonyBackButton(config) {
	return withIndexPage(config, (mod) => {
		const source = mod.modResults;
		if (typeof source !== 'string' || source.includes('dispatchBackPress')) {
			return mod;
		}

		mod.modResults = source.replace(STRUCT_ANCHOR, STRUCT_ANCHOR + ON_BACK_PRESS);

		return mod;
	});
};
