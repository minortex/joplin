import shimInitShared from './shimInitShared';

import shim from '@joplin/lib/shim';
const { GeolocationReact } = require('../geolocation-react.js');
import FsDriverRN from '../fs-driver/fs-driver-rn';
import { AppState, Linking } from 'react-native';
import { reloadAppAsync } from 'expo';
import * as RNFS from '@dr.pogodin/react-native-fs';
import { isHarmony, mobilePlatformFromPlatformOs } from '../platform';
import RnVersionInfo from '../rnVersionInfo';
import { Buffer } from 'buffer';
import { TurboModuleRegistry } from 'react-native';
import { FetchOptions } from '@joplin/lib/shim';

// rn-fetch-blob has no HarmonyOS (RNOH) implementation, so it's required
// lazily. On HarmonyOS the code paths below fall back to RNFS instead.
const getRNFetchBlob = (): typeof import('rn-fetch-blob').default => require('rn-fetch-blob').default;

interface JoplinWebDavModule {
	request(request: { method: string; url: string; headers: Record<string, string>; body: string; filePath?: string }): Promise<string>;
}

const getJoplinWebDav = (): JoplinWebDavModule => {
	return TurboModuleRegistry.get('JoplinWebDav') as unknown as JoplinWebDavModule;
};

// WebDAV extension methods (PROPFIND/MKCOL/MOVE) aren't supported by RN's
// networking layer, so on HarmonyOS they're sent through the JoplinWebDav
// TurboModule. Returns a fetch Response-like object.
const harmonyWebDavRequest = async (url: string, options: FetchOptions) => {
	const headers: Record<string, string> = { ...(options.headers ?? {}) };
	for (const key of Object.keys(headers)) {
		// HarmonyOS rejects a caller-supplied Content-Length.
		if (key.toLowerCase() === 'content-length') delete headers[key];
	}
	const response = JSON.parse(await getJoplinWebDav().request({
		method: options.method ?? 'GET',
		url,
		headers,
		body: options.body ?? '',
	})) as { status: number; headers: Record<string, string>; body: string };

	return {
		ok: response.status >= 200 && response.status < 300,
		status: response.status,
		statusText: '',
		headers: response.headers,
		text: async () => response.body,
		json: async () => JSON.parse(response.body),
	} as unknown as Response;
};

// Expo's fetch returns a standard Response, whose headers object only exposes
// forEach(). Convert it to a plain map for the callers that expect one.
const responseHeadersToRecord = (headers: unknown): Record<string, string> => {
	const out: Record<string, string> = {};
	const target = headers as { forEach?: (callback: (value: string, key: string)=> void)=> void } | null;
	if (target && typeof target.forEach === 'function') {
		// Headers is not an array, it only exposes forEach().
		// eslint-disable-next-line github/array-foreach
		target.forEach((value: string, key: string) => {
			out[key.toLowerCase()] = value;
		});
	}
	return out;
};

export default function shimInit() {
	shim.Geolocation = GeolocationReact;

	shim.fsDriver = () => {
		if (!shim.fsDriver_) {
			shim.fsDriver_ = new FsDriverRN();
		}
		return shim.fsDriver_;
	};

	// react-native-quick-crypto / react-native-nitro-modules have no HarmonyOS
	// (RNOH) implementation. HarmonyOS uses a crypto backend built on the system
	// crypto framework instead (services/e2ee/crypto.harmony.ts); every other
	// platform loads the quick-crypto based E2EE stack.
	shim.crypto = isHarmony()
		? require('../../services/e2ee/crypto.harmony').default
		: require('../../services/e2ee/crypto').default;

	shim.randomBytes = async (count: number) => {
		if (isHarmony()) {
			const harmonyCrypto = require('../../services/e2ee/crypto.harmony').default;
			return [...await harmonyCrypto.randomBytes(count)];
		}
		const { randomBytes } = require('react-native-quick-crypto');
		return new Promise<number[]>((resolve, reject) => {
			randomBytes(count, (error: Error|null, buffer: Uint8Array) => {
				if (error) {
					reject(error);
					return;
				}
				const temp = [];
				for (let i = 0; i < buffer.length; i++) {
					temp.push(buffer[i]);
				}
				resolve(temp);
			});
		});
	};

	// This function can be used to debug "Network Request Failed" errors. It
	// uses the native XMLHttpRequest which is more likely to get the proper
	// response and error message.

	/* eslint-disable no-console */

	shim.debugFetch = async (url, options = null) => {
		options = {
			method: 'GET',
			headers: {},
			...options,
		};

		return new Promise((resolve, reject) => {
			const xhr = new XMLHttpRequest();
			xhr.open(options.method, url, true);

			for (const [key, value] of Object.entries(options.headers as Record<string, string>)) {
				xhr.setRequestHeader(key, value);
			}

			xhr.onload = function() {
				console.info('======================== XHR RESPONSE');
				console.info(xhr.getAllResponseHeaders());
				console.info('-------------------------------------');
				// console.info(xhr.responseText);
				console.info('======================== XHR RESPONSE');

				resolve(xhr.responseText);
			};

			xhr.onerror = function() {
				console.info('======================== XHR ERROR');
				console.info(xhr.getAllResponseHeaders());
				console.info('-------------------------------------');
				console.info(xhr.responseText);
				console.info('======================== XHR ERROR');

				reject(new Error(xhr.responseText));
			};

			// TODO: Send POST data here if needed
			xhr.send();
		});
	};

	/* eslint-enable */

	shim.fetchBlob = async function(url, options) {
		if (!options || !options.path) throw new Error('fetchBlob: target file path is missing');

		const headers = options.headers ? options.headers : {};
		const method = options.method ? options.method : 'GET';
		const overwrite = 'overwrite' in options ? options.overwrite : true;

		let localFilePath = options.path;
		const documentDir = isHarmony() ? RNFS.DocumentDirectoryPath : getRNFetchBlob().fs.dirs.DocumentDir;
		if (localFilePath.indexOf('/') !== 0) localFilePath = `${documentDir}/${localFilePath}`;

		if (!overwrite) {
			if (await shim.fsDriver().exists(localFilePath)) {
				return { ok: true };
			}
		}

		delete options.path;
		delete options.overwrite;

		if (isHarmony()) {
			// Downloads go through the Expo fetch implementation too (same reason
			// as uploads): it hands back the raw bytes, which are then written to
			// the local file as base64.
			const response = await shim.fetch(url, { method, headers } as FetchOptions);
			const data = Buffer.from(await response.arrayBuffer());
			await shim.fsDriver().writeFile(localFilePath, data.toString('base64'), 'base64');
			return {
				ok: response.status < 400,
				path: localFilePath,
				status: response.status,
				headers: responseHeadersToRecord(response.headers),
				text: () => '',
				json: () => {},
			};
		}

		const doFetchBlob = () => {
			type Method = 'POST' | 'GET' | 'DELETE' | 'PUT';
			return getRNFetchBlob().config({
				path: localFilePath,
				trusty: options.ignoreTlsErrors,
			}).fetch(method as Method, url, headers);
		};

		try {
			const response = await shim.fetchWithRetry(doFetchBlob, options);

			// Returns an object that's roughly compatible with a standard Response object
			const output = {
				ok: response.respInfo.status < 400,
				path: response.data,
				status: response.respInfo.status,
				headers: response.respInfo.headers,
				// If response type is 'path' then calling text() or json() (or base64())
				// on RNFetchBlob response object will make it read the file on the native thread,
				// serialize it, and send over the RN bridge.
				// For larger files this can cause the app to crash.
				// For these type of responses we're not using the response text anyway
				// so can override it here to return empty values
				text: response.type === 'path' ? () => '' : response.text,
				json: response.type === 'path' ? () => {} : response.json,
			};

			return output;
		} catch (error) {
			throw new Error(`fetchBlob: ${method} ${url}: ${error.toString()}`);
		}
	};

	shim.uploadBlob = async function(url, options) {
		if (!options || !options.path) throw new Error('uploadBlob: source file path is missing');

		const headers = options.headers ? options.headers : {};
		const method = options.method ? options.method : 'POST';

		if (isHarmony()) {
			// Content-Type defaults to the file type; WebDAV only cares about the bytes.
			if (!headers['Content-Type']) headers['Content-Type'] = 'application/octet-stream';
			// Preferably the file is streamed straight from disk by the native side,
			// so its bytes never pass through JS (no base64 encoding, no 33% size
			// inflation, no extra copy). If that fails for any reason, fall back to
			// handing a `Uint8Array` to the Expo fetch implementation.
			const cleanHeaders = (): Record<string, string> => {
				const out: Record<string, string> = {};
				for (const [key, value] of Object.entries(headers as Record<string, string>)) {
					if (key.toLowerCase() !== 'content-length') out[key] = value;
				}
				return out;
			};
			try {
				const nativeResponse = JSON.parse(await getJoplinWebDav().request({
					method,
					url,
					headers: cleanHeaders(),
					body: '',
					filePath: options.path,
				})) as { status: number; headers: Record<string, string>; body: string };
				return {
					ok: nativeResponse.status < 400,
					data: nativeResponse.body,
					text: () => nativeResponse.body,
					json: () => JSON.parse(nativeResponse.body),
					status: nativeResponse.status,
					headers: nativeResponse.headers,
				};
			} catch (nativeError) {
				// eslint-disable-next-line no-console
				console.warn('uploadBlob: native file upload failed, falling back to in-memory upload', nativeError);
			}
			const base64 = await shim.fsDriver().readFile(options.path, 'base64');
			const bytes = new Uint8Array(Buffer.from(base64, 'base64'));
			// Expo fetch accepts binary bodies at runtime, but the shared
			// FetchOptions type only models string bodies.
			const fetchOptions = { method, headers, body: bytes } as unknown as FetchOptions;
			const response = await shim.fetch(url, fetchOptions);
			const responseText = await response.text();
			return {
				ok: response.status < 400,
				data: responseText,
				text: () => responseText,
				json: () => JSON.parse(responseText),
				status: response.status,
				headers: responseHeadersToRecord(response.headers),
			};
		}

		try {
			const response = await getRNFetchBlob().config({
				trusty: options.ignoreTlsErrors,
			}).fetch(method, url, headers, getRNFetchBlob().wrap(options.path));

			// Returns an object that's roughly compatible with a standard Response object
			return {
				ok: response.respInfo.status < 400,
				data: response.data,
				text: response.text,
				json: response.json,
				status: response.respInfo.status,
				headers: response.respInfo.headers,
			};
		} catch (error) {
			throw new Error(`uploadBlob: ${method} ${url}: ${error.toString()}`);
		}
	};

	shim.readLocalFileBase64 = async function(path) {
		// rn-fetch-blob has no HarmonyOS (RNOH) implementation; RNFS does.
		if (isHarmony()) return RNFS.readFile(path, 'base64');
		return getRNFetchBlob().fs.readFile(path, 'base64');
	};

	shim.openUrl = url => {
		return Linking.openURL(url);
	};

	shim.mobilePlatform = () => {
		return mobilePlatformFromPlatformOs();
	};

	shim.isAppleSilicon = () => {
		return false;
	};

	shim.appVersion = () => {
		return RnVersionInfo.appVersion;
	};

	shim.restartApp = () => {
		void reloadAppAsync();
	};

	shim.waitForFrame = () => {
		// Animation frames do not fire while the app is in the background.
		if (AppState.currentState !== 'active') {
			return Promise.resolve(Date.now());
		}
		return new Promise<number>((resolve) => {
			requestAnimationFrame(() => {
				resolve(Date.now());
			});
		});
	};

	shimInitShared();

	if (isHarmony()) {
		// RNOH's NetworkingTurboModule only supports the RFC-standard HTTP
		// methods, so WebDAV's extension methods (PROPFIND/MKCOL/MOVE) can't go
		// through the normal `fetch`. Route them through the JoplinWebDav
		// TurboModule, which uses @ohos.net.http's customMethod. Standard
		// methods keep using the RN fetch set up by shimInitShared().
		const rnFetch = shim.fetch;
		shim.fetch = async (url, options = null) => {
			options = options ?? {};
			const method = (options.method ?? 'GET').toUpperCase();
			if (['PROPFIND', 'MKCOL', 'MOVE'].includes(method)) {
				return harmonyWebDavRequest(url, options as FetchOptions);
			}
			// HarmonyOS rejects a caller-supplied `Content-Length` header with a
			// 401 "Parameter error" before the request leaves the device (the
			// length is derived from the body by the network stack). Joplin sets
			// it explicitly for WebDAV PUTs, so drop it here.
			const sanitizedOptions: FetchOptions = { ...(options as FetchOptions) };
			if (sanitizedOptions.headers) {
				const headers = { ...sanitizedOptions.headers } as Record<string, string>;
				for (const key of Object.keys(headers)) {
					if (key.toLowerCase() === 'content-length') delete headers[key];
				}
				sanitizedOptions.headers = headers;
			}
			return rnFetch(url, sanitizedOptions);
		};
	}
}
