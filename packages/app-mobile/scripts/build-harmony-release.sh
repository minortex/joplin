#!/usr/bin/env bash
#
# Backwards-compatible entry point: builds the release target.
# The general build lives in scripts/build-harmony.sh (targets, artifacts,
# incremental prebuild, signing, install).

set -euo pipefail
script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
exec "${script_dir}/build-harmony.sh" --target "${HARMONY_TARGET:-release}" "$@"
