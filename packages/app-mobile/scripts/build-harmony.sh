#!/usr/bin/env bash
#
# Build the HarmonyOS package for a given target.
#
# A "target" is a variant of the app that can be installed next to the others:
# the production build, a `*.test` build for side-by-side testing, etc. Targets
# are declared in signing/targets.json5 (see signing/targets.example.json5) and
# are applied by app.config.js, so app.json is never edited by a build.
#
# The build stays incremental: prebuild is skipped when the native project
# already matches the target, and hvigor always runs in its normal (cached)
# mode - never `prebuild --sync`, never a clean.
#
# Examples:
#   scripts/build-harmony.sh                          # release HAP
#   scripts/build-harmony.sh --artifact app           # release .app for AppGallery
#   scripts/build-harmony.sh --target test --install  # side-by-side test build
#   scripts/build-harmony.sh --prebuild               # force a manifest refresh

set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
app_dir="$(cd "${script_dir}/.." && pwd)"
repo_dir="$(cd "${app_dir}/../.." && pwd)"
harmony_dir="${app_dir}/harmony"
output_dir="${app_dir}/.harmony-output"
state_file="${app_dir}/.expo/harmony/build-target.json"
sign_tool="${repo_dir}/../clt26/command-line-tools/sdk/default/openharmony/toolchains/lib/hap-sign-tool.jar"

target="${HARMONY_TARGET:-release}"
artifact="hap"
prebuild_mode="auto" # auto | always | never
do_install=0
dry_run=0
build_mode_override=""
out_file=""

usage() {
	cat <<'EOF'
Usage: scripts/build-harmony.sh [options]

  -t, --target NAME   Target from signing/targets.json5 (default: release)
      --artifact KIND hap (default) or app (unsigned -> signed AppGallery pack)
      --prebuild      Always refresh the native project before building
      --no-prebuild   Never refresh it (fail instead, if it drifted)
      --debug         Build with buildMode=debug (default comes from the target)
      --out FILE      Write the signed artifact to FILE
      --install       Install the result with hdc and start it
      --dry-run       Print the resolved target and exit
  -h, --help          Show this help

Environment:
  HARMONY_TARGET            Default target (same as --target)
  HARMONY_TARGETS           Alternate targets file (default: signing/targets.json5)
  HARMONY_SIGNING_CONFIG    Alternate signing config for the selected target
  HARMONY_CLT               DevEco command-line-tools (see scripts/harmony-env.sh)
EOF
}

while [ "$#" -gt 0 ]; do
	case "$1" in
		-t|--target) target="$2"; shift 2 ;;
		--artifact) artifact="$2"; shift 2 ;;
		--prebuild) prebuild_mode="always"; shift ;;
		--no-prebuild) prebuild_mode="never"; shift ;;
		--debug) build_mode_override="debug"; shift ;;
		--out) out_file="$2"; shift 2 ;;
		--install) do_install=1; shift ;;
		--dry-run) dry_run=1; shift ;;
		-h|--help) usage; exit 0 ;;
		*) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
	esac
done

case "${artifact}" in
	hap|app) ;;
	*) echo "--artifact must be 'hap' or 'app', got '${artifact}'" >&2; exit 2 ;;
esac

# Effective target metadata. app.config.js resolves the overrides, so it stays
# the single place that decides what a target changes.
meta_json="$(
	cd "${app_dir}"
	JOPLIN_HARMONY_TARGET="${target}" node -e '
		const fs = require("fs");
		const path = require("path");
		const JSON5 = require("json5");
		const config = require("./app.config.js")({ config: require("./app.json") });
		const name = process.env.JOPLIN_HARMONY_TARGET;
		const targetsFile = process.env.JOPLIN_HARMONY_TARGETS
			? path.resolve(process.env.JOPLIN_HARMONY_TARGETS)
			: path.resolve("signing/targets.json5");
		let definition = {};
		if (fs.existsSync(targetsFile)) {
			definition = (JSON5.parse(fs.readFileSync(targetsFile, "utf8")).targets ?? {})[name] ?? {};
		}
		if (!Object.keys(definition).length && name !== "release") {
			console.error(`Unknown target "${name}": add it to ${path.relative(process.cwd(), targetsFile)}.`);
			process.exit(1);
		}
		const signingConfig = process.env.HARMONY_SIGNING_CONFIG
			|| definition.signingConfig
			|| (name === "release" ? "signing/joplin-release.json5" : `signing/${name}.json5`);
		process.stdout.write(JSON.stringify({
			bundleName: config.harmony.bundleName,
			label: config.harmony.label,
			versionCode: config.harmony.versionCode,
			versionName: config.harmony.versionName,
			signingConfig,
			buildMode: definition.buildMode || "release",
		}));
	'
)"

field() { node -e 'process.stdout.write(String(JSON.parse(process.argv[1])[process.argv[2]] ?? ""))' "${meta_json}" "$1"; }

bundle_name="$(field bundleName)"
label="$(field label)"
version_name="$(field versionName)"
version_code="$(field versionCode)"
build_mode="${build_mode_override:-$(field buildMode)}"
signing_config="$(field signingConfig)"
[ -f "${app_dir}/${signing_config}" ] || { echo "Signing config not found: ${app_dir}/${signing_config}" >&2; exit 1; }

signature() {
	cd "${app_dir}"
	node -e '
		const crypto = require("crypto");
		const fs = require("fs");
		const path = require("path");
		const inputs = ["app.json", "app.config.js", "package.json"];
		const walk = dir => {
			for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
				const full = path.join(dir, entry.name);
				if (entry.isDirectory()) walk(full); else inputs.push(full);
			}
		};
		walk("harmony-plugins");
		const hash = crypto.createHash("sha256");
		for (const file of inputs) {
			hash.update(file);
			hash.update(fs.readFileSync(path.join(path.resolve(), file)));
		}
		hash.update(process.argv[1]);
		process.stdout.write(hash.digest("hex"));
	' "${meta_json}"
}

current_native_bundle() {
	node -e '
		const fs = require("fs");
		try {
			const text = fs.readFileSync(process.argv[1], "utf8");
			process.stdout.write((text.match(/"bundleName"\s*:\s*"([^"]+)"/) ?? [])[1] ?? "");
		} catch { process.stdout.write(""); }
	' "${harmony_dir}/AppScope/app.json5"
}

native_is_current() {
	[ -f "${state_file}" ] || return 1
	[ "$(current_native_bundle)" = "${bundle_name}" ] || return 1
	node -e '
		const fs = require("fs");
		const state = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
		process.exit(state.signature === process.argv[2] ? 0 : 1);
	' "${state_file}" "$(signature)"
}

needs_prebuild() {
	case "${prebuild_mode}" in
		always) return 0 ;;
		never) return 1 ;;
		*) native_is_current && return 1 || return 0 ;;
	esac
}

cd "${app_dir}"
source scripts/harmony-env.sh

if [ "${dry_run}" = "1" ]; then
	echo "target:        ${target}"
	echo "bundleName:    ${bundle_name}"
	echo "label:         ${label}"
	echo "version:       ${version_name} (${version_code})"
	echo "buildMode:     ${build_mode}"
	echo "signingConfig: ${signing_config}"
	echo "artifact:      ${artifact}"
	needs_prebuild && echo "prebuild:      would run" || echo "prebuild:      would be skipped (native project matches the target)"
	exit 0
fi

echo "==> Target: ${target}  (${bundle_name} ${version_name}/${version_code}, ${build_mode}, signing: ${signing_config})"

if needs_prebuild; then
	echo "==> Refreshing the native project (prebuild --no-clean)"
	JOPLIN_HARMONY_TARGET="${target}" ./node_modules/.bin/expo-harmony prebuild --no-clean
	mkdir -p "$(dirname "${state_file}")"
	node -e '
		const fs = require("fs");
		fs.writeFileSync(process.argv[1], JSON.stringify({ target: process.argv[2], signature: process.argv[3] }, null, 2));
	' "${state_file}" "${target}" "$(signature)"
else
	echo "==> Native project already matches this target, skipping prebuild"
fi

if [ "${artifact}" = "app" ]; then
	echo "==> hvigor assembleApp"
	(
		cd "${harmony_dir}"
		hvigorw --mode project -p product=default -p buildMode="${build_mode}" --no-daemon assembleApp
	)
	unsigned="$(find "${harmony_dir}/build/outputs" -name '*.app' -newer "${harmony_dir}/AppScope/app.json5" -print 2>/dev/null | sort | tail -1)"
	[ -n "${unsigned}" ] || unsigned="$(find "${harmony_dir}/build/outputs" -name '*-unsigned.app' -print 2>/dev/null | sort | tail -1)"
	default_out="${output_dir}/joplite-${version_name}-${target}.app"
else
	echo "==> hvigor assembleHap"
	(
		cd "${harmony_dir}"
		hvigorw --mode module -p product=default -p module=entry@default -p buildMode="${build_mode}" -p debuggable=false --no-daemon assembleHap
	)
	unsigned="${harmony_dir}/entry/build/default/outputs/default/entry-default-unsigned.hap"
	default_out="${output_dir}/joplite-${version_name}-${target}.hap"
fi

[ -f "${unsigned}" ] || { echo "Build output not found: ${unsigned}" >&2; exit 1; }

signed="${out_file:-${default_out}}"
mkdir -p "$(dirname "${signed}")"

# Signing material paths in the config may be relative to the config file or to
# the shared work/signing directory (that is how the debug keys are referenced).
material_json="$(
	node -e '
		const fs = require("fs");
		const path = require("path");
		const JSON5 = require("json5");
		const configFile = path.resolve(process.argv[1]);
		const repoDir = path.resolve(process.argv[2]);
		const material = { ...JSON5.parse(fs.readFileSync(configFile, "utf8")).material };
		for (const key of ["certpath", "profile", "storeFile"]) {
			const candidates = [
				path.isAbsolute(material[key]) ? material[key] : path.resolve(path.dirname(configFile), material[key]),
				path.resolve(repoDir, "../work/signing", path.basename(material[key])),
			];
			const found = candidates.find(file => fs.existsSync(file));
			if (!found) {
				console.error(`Signing material not found: ${material[key]} (referenced by ${configFile}).`);
				process.exit(1);
			}
			material[key] = found;
		}
		process.stdout.write(JSON.stringify(material));
	' "${app_dir}/${signing_config}" "${repo_dir}"
)"
material() { node -e 'process.stdout.write(String(JSON.parse(process.argv[1])[process.argv[2]]))' "${material_json}" "$1"; }

echo "==> Signing $(basename "${unsigned}") -> ${signed}"
rm -f "${signed}"
java -jar "${sign_tool}" sign-app \
	-mode localSign \
	-keyAlias "$(material keyAlias)" \
	-keyPwd "$(material keyPassword)" \
	-keystorePwd "$(material storePassword)" \
	-signAlg "$(material signAlg)" \
	-appCertFile "$(material certpath)" \
	-profileFile "$(material profile)" \
	-keystoreFile "$(material storeFile)" \
	-inFile "${unsigned}" \
	-outFile "${signed}"

verify_dir="$(mktemp -d)"
trap 'rm -rf "${verify_dir}"' EXIT
java -jar "${sign_tool}" verify-app -inFile "${signed}" -outProfile "${verify_dir}/profile.p7b" -outCertChain "${verify_dir}/chain.cer" | tail -1
profile_type="$(node -e '
	const fs = require("fs");
	const text = fs.readFileSync(process.argv[1], "utf8");
	process.stdout.write((text.match(/"type"\s*:\s*"(debug|release)"/) ?? [])[1] ?? "?");
' "${verify_dir}/profile.p7b")"

echo
echo "Target:   ${target} (${label})"
echo "Bundle:   ${bundle_name}  ${version_name} (${version_code})"
echo "Artifact: ${signed}"
echo "Size:     $(du -h "${signed}" | cut -f1)"
echo "SHA-256:  $(sha256sum "${signed}" | cut -d' ' -f1)"
echo "Profile:  ${profile_type}"

if [ "${do_install}" = "1" ]; then
	echo "==> Installing"
	hdc install -r "${signed}"
	hdc shell "aa start -a EntryAbility -b ${bundle_name}"
fi
