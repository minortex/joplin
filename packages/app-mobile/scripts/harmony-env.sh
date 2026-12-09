#!/usr/bin/env bash
# Environment helper for building the Joplin HarmonyOS (RNOH) POC.
#
# Sources DevEco/HarmonyOS command-line-tools into PATH and works around a
# host-toolchain issue: the HarmonyOS BiSheng linker (ld.lld) is linked against
# the legacy `libxml2.so.2` soname, which modern distributions (e.g. Arch, which
# ships only `libxml2.so.16`) no longer provide. We create a local shim that
# points the legacy soname at the system libxml2 and expose it via
# LD_LIBRARY_PATH, without touching the system.
#
# Usage:
#   source scripts/harmony-env.sh        # just set up the environment
#   scripts/harmony-env.sh <cmd> [args]  # run <cmd> with the environment
#
# Configure the SDK location with HARMONY_CLT (defaults to the repo's
# ../clt26/command-line-tools, i.e. a sibling of the joplin checkout).

set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
app_dir="$(cd "${script_dir}/.." && pwd)"
repo_dir="$(cd "${app_dir}/../.." && pwd)"

HARMONY_CLT="${HARMONY_CLT:-${repo_dir}/../clt26/command-line-tools}"

if [ ! -d "${HARMONY_CLT}/sdk" ]; then
	echo "HarmonyOS command-line-tools not found at ${HARMONY_CLT}." >&2
	echo "Set HARMONY_CLT to the directory containing bin/, sdk/, ohpm/." >&2
	return 1 2>/dev/null || exit 1
fi

export DEVECO_SDK_HOME="${HARMONY_CLT}/sdk"
export OHOS_SDK_HOME="${DEVECO_SDK_HOME}"
export PATH="${HARMONY_CLT}/bin:${HARMONY_CLT}/sdk/default/openharmony/toolchains:${HARMONY_CLT}/ohpm/bin:${PATH}"

# ld.lld needs libxml2.so.2. Build a shim in a git-ignored directory.
hostlibs="${app_dir}/.harmony-hostlibs"
mkdir -p "${hostlibs}"
if [ ! -e "${hostlibs}/libxml2.so.2" ]; then
	for candidate in /usr/lib/libxml2.so.16 /usr/lib/x86_64-linux-gnu/libxml2.so.16 /usr/lib64/libxml2.so.16; do
		if [ -e "${candidate}" ]; then
			ln -sf "${candidate}" "${hostlibs}/libxml2.so.2"
			break
		fi
	done
fi
if [ -e "${hostlibs}/libxml2.so.2" ]; then
	export LD_LIBRARY_PATH="${hostlibs}:${LD_LIBRARY_PATH:-}"
fi

if [ "$#" -gt 0 ]; then
	exec "$@"
fi
