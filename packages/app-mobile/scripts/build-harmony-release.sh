#!/usr/bin/env bash

set -euo pipefail

app_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
repo_dir="$(cd "${app_dir}/../.." && pwd)"
harmony_dir="${app_dir}/harmony"
signing_file="${HARMONY_SIGNING_CONFIG:-${app_dir}/signing/joplin-release.json5}"
if [ ! -f "${signing_file}" ]; then
	signing_file="${app_dir}/signing/joplin-debug.json5"
fi
unsigned_hap="${harmony_dir}/entry/build/default/outputs/default/entry-default-unsigned.hap"
signed_hap="${harmony_dir}/entry/build/default/outputs/default/entry-default-signed.hap"
sign_tool="${repo_dir}/../clt26/command-line-tools/sdk/default/openharmony/toolchains/lib/hap-sign-tool.jar"

cd "${app_dir}"
source scripts/harmony-env.sh

export EXPO_HARMONY_SIGNING_CONFIG_FILE=".${signing_file#${app_dir}}"
./node_modules/.bin/expo-harmony prebuild

(
	cd harmony
	hvigorw --mode module -p product=default -p module=entry@default -p buildMode=release -p debuggable=false --no-daemon assembleHap
)

read_config() {
	node -e "const fs=require('fs'),path=require('path'),JSON5=require('json5'); const file=path.resolve('${signing_file}'); const c=JSON5.parse(fs.readFileSync(file,'utf8')); const m=c.material; for (const key of ['certpath','profile','storeFile']) m[key]=path.resolve(path.dirname(file),m[key]); process.stdout.write(JSON.stringify(m));"
}

config="$(read_config)"
field() {
	node -e "process.stdout.write(JSON.parse(process.argv[1])[process.argv[2]])" "${config}" "$1"
}

rm -f "${signed_hap}"
java -jar "${sign_tool}" sign-app \
	-mode localSign \
	-keyAlias "$(field keyAlias)" \
	-keyPwd "$(field keyPassword)" \
	-keystorePwd "$(field storePassword)" \
	-signAlg "$(field signAlg)" \
	-appCertFile "$(field certpath)" \
	-profileFile "$(field profile)" \
	-keystoreFile "$(field storeFile)" \
	-inFile "${unsigned_hap}" \
	-outFile "${signed_hap}"

java -jar "${sign_tool}" verify-app \
	-inFile "${signed_hap}" \
	-outProfile "${signed_hap}.p7b" \
	-outCertChain "${signed_hap}.cer"

rm -f "${signed_hap}.cer" "${signed_hap}.p7b"
echo "Signed HAP: ${signed_hap}"
