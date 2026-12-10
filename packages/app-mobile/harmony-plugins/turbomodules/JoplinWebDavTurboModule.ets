/*
 * ArkTS implementation of the `JoplinWebDav` TurboModule, backed by the
 * HarmonyOS network stack (@ohos.net.http).
 *
 * RNOH's own NetworkingTurboModule only maps the RFC-standard HTTP methods
 * (OPTIONS/GET/HEAD/POST/PUT/DELETE/TRACE/CONNECT/PATCH), so WebDAV's extension
 * methods (PROPFIND/MKCOL/MOVE) can't be sent over the normal RN `fetch`: the
 * bridge reports `Unsupported HTTP method` (or silently fails on older
 * versions). HarmonyOS itself supports arbitrary methods via
 * `http.HttpRequestOptions.customMethod`, so this module exposes a single
 * generic request method that uses it.
 *
 * Response bodies cross the bridge as strings. The paired C++ half
 * (JoplinWebDavSpec.*) exposes the method name to JS.
 *
 * See docs/harmony-poc.md.
 */
import { UITurboModule } from '@rnoh/react-native-openharmony';
import http from '@ohos.net.http';
import fs from '@ohos.file.fs';

interface WebDavRequest {
	method: string;
	url: string;
	headers?: Record<string, string>;
	body?: string;
	// When set, the request payload is read from this local file and sent as raw
	// bytes. This avoids encoding the file as base64 on the JS side, which would
	// inflate it by ~33% and require an extra encode/decode round trip.
	filePath?: string;
}

interface WebDavResponse {
	status: number;
	headers: Record<string, string>;
	body: string;
}

export class JoplinWebDavTurboModule extends UITurboModule {
	static readonly NAME: string = 'JoplinWebDav';

	async request(request: WebDavRequest): Promise<string> {
		const client = http.createHttp();
		try {
			const requestHeaders: Record<string, string> = request.headers ?? {};
			let extraData: string | ArrayBuffer | undefined = undefined;
			if (request.filePath) {
				const stat = fs.statSync(request.filePath);
				const buffer = new ArrayBuffer(stat.size);
				const file = fs.openSync(request.filePath, fs.OpenMode.READ_ONLY);
				try {
					fs.readSync(file.fd, buffer);
				} finally {
					fs.closeSync(file);
				}
				extraData = buffer;
			} else {
				extraData = request.body ?? undefined;
			}
			const options: http.HttpRequestOptions = {
				method: http.RequestMethod.POST,
				customMethod: request.method,
				header: requestHeaders,
				extraData: extraData,
				readTimeout: 120000,
				connectTimeout: 120000,
			};
			const response = await client.request(request.url, options);
			const headers: Record<string, string> = {};
			const responseHeaders = response.header as Record<string, Object>;
			for (const key of Object.keys(responseHeaders)) {
				headers[key.toLowerCase()] = String(responseHeaders[key]);
			}
			const result: WebDavResponse = {
				status: response.responseCode,
				headers,
				body: typeof response.result === 'string' ? response.result : '',
			};
			return JSON.stringify(result);
		} finally {
			client.destroy();
		}
	}
}
