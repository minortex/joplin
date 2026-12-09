// Config plugin: inject the string resources referenced by the HarmonyOS
// permission `reason` fields declared in `app.json` (`harmony.permissions`).
//
// HarmonyOS requires every `user_grant` permission entry to carry a `reason`
// that resolves to a `$string:` resource; the resource itself must live in the
// module's `resources/base/element/string.json`. This plugin adds those strings
// to the generated (CNG) project so `app.json` stays the single source of
// truth for the permission list.
//
// See docs/harmony-poc.md.
const { withStrings, HarmonyResources } = require('@expo-harmony/config-plugins');

const PERMISSION_REASONS = {
	joplin_permission_reason_location: '用于在笔记中保存创建位置',
};

module.exports = function withJoplinHarmonyPermissions(config) {
	return withStrings(config, (mod) => {
		const entry = mod.modResults.entry ??= {};
		for (const [name, value] of Object.entries(PERMISSION_REASONS)) {
			HarmonyResources.setString(entry, { name, value });
		}
		entry.string.sort((left, right) => left.name.localeCompare(right.name, 'en'));
		return mod;
	});
};
