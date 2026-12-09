// DER <-> JWK helpers and a WebCryptoSlice shim for the HarmonyOS RSA backend.
//
// HarmonyOS's @ohos.security.cryptoFramework has no WebCrypto and no JWK
// support: it only imports/exports RSA keys as PEM/DER (X.509 SPKI,
// PKCS#8, PKCS#1). Joplin's PPK "RsaV2"/"RsaV3" algorithms, however, store
// and exchange RSA keys as JWK JSON and encrypt with RSA-OAEP(SHA-256).
//
// This module bridges the two: it converts JWK <-> DER/PEM in JavaScript and
// exposes a `WebCryptoSlice` (the subset of `crypto.subtle` that
// lib/services/e2ee/ppk/webCrypto uses) so that WebCryptoRsa runs unchanged on
// top of the JoplinRsa TurboModule.
import { Buffer } from 'buffer';
import { TurboModuleRegistry } from 'react-native';
import { WebCryptoSlice } from '@joplin/lib/services/e2ee/ppk/webCrypto/WebCryptoRsa';

interface JoplinRsaModule {
	generateKeyPair(keySizeBits: number, publicKeyFormat: string, privateKeyFormat: string): Promise<string>;
	oaepEncrypt(keySizeBits: number, publicKeyPem: string, dataBase64: string): Promise<string>;
	oaepDecrypt(keySizeBits: number, privateKeyPem: string, dataBase64: string): Promise<string>;
	pkcs1Encrypt(keySizeBits: number, publicKeyPem: string, dataBase64: string): Promise<string>;
	pkcs1Decrypt(keySizeBits: number, privateKeyPem: string, dataBase64: string): Promise<string>;
}

export const nativeRsa = TurboModuleRegistry.get('JoplinRsa') as unknown as JoplinRsaModule;

// A minimal DER reader/writer. RSA key structures are simple enough that this
// covers everything we need without a full ASN.1 library.
type DerNode = { tag: number; content: Uint8Array; end: number };

const readNode = (buffer: Uint8Array, offset: number): DerNode => {
	const tag = buffer[offset];
	const lengthByte = buffer[offset + 1];
	let length = lengthByte;
	let headerSize = 2;
	if (lengthByte & 0x80) {
		const lengthSize = lengthByte & 0x7f;
		length = 0;
		for (let i = 0; i < lengthSize; i++) {
			length = (length << 8) | buffer[offset + 2 + i];
		}
		headerSize = 2 + lengthSize;
	}
	return {
		tag,
		content: buffer.subarray(offset + headerSize, offset + headerSize + length),
		end: offset + headerSize + length,
	};
};

const readChildren = (content: Uint8Array): Uint8Array[] => {
	const children: Uint8Array[] = [];
	let offset = 0;
	while (offset < content.length) {
		const node = readNode(content, offset);
		children.push(node.content);
		offset = node.end;
	}
	return children;
};

const readChildTags = (content: Uint8Array): { tag: number; content: Uint8Array }[] => {
	const children: { tag: number; content: Uint8Array }[] = [];
	let offset = 0;
	while (offset < content.length) {
		const node = readNode(content, offset);
		children.push({ tag: node.tag, content: node.content });
		offset = node.end;
	}
	return children;
};

const writeLength = (length: number): Uint8Array => {
	if (length < 0x80) return new Uint8Array([length]);
	const bytes: number[] = [];
	while (length > 0) {
		bytes.unshift(length & 0xff);
		length >>>= 8;
	}
	return new Uint8Array([0x80 | bytes.length, ...bytes]);
};

const writeTlv = (tag: number, content: Uint8Array): Uint8Array => {
	const length = writeLength(content.length);
	const output = new Uint8Array(1 + length.length + content.length);
	output[0] = tag;
	output.set(length, 1);
	output.set(content, 1 + length.length);
	return output;
};

const concat = (...buffers: Uint8Array[]): Uint8Array => {
	const total = buffers.reduce((sum, buffer) => sum + buffer.length, 0);
	const output = new Uint8Array(total);
	let offset = 0;
	for (const buffer of buffers) {
		output.set(buffer, offset);
		offset += buffer.length;
	}
	return output;
};

// DER INTEGERs are big-endian, two's-complement (a leading 0x00 keeps the value
// positive). JWK base64url fields are the unsigned big-endian bytes.
const derInteger = (magnitude: Uint8Array): Uint8Array => {
	let start = 0;
	while (start < magnitude.length - 1 && magnitude[start] === 0) start++;
	let value = magnitude.subarray(start);
	if (value[0] & 0x80) value = concat(new Uint8Array([0]), value);
	return writeTlv(0x02, value);
};

const derIntegerToBase64Url = (derIntegerContent: Uint8Array): string => {
	let start = 0;
	while (start < derIntegerContent.length - 1 && derIntegerContent[start] === 0) start++;
	return Buffer.from(derIntegerContent.subarray(start)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
};

const base64UrlToBytes = (value: string): Uint8Array => {
	return new Uint8Array(Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64'));
};

const oidRsaEncryption = new Uint8Array([0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01]);
const derNull = new Uint8Array([0x05, 0x00]);

export interface RsaJwk {
	kty: 'RSA';
	n: string;
	e: string;
	d?: string;
	p?: string;
	q?: string;
	dp?: string;
	dq?: string;
	qi?: string;
}

const rsaPrivateKeyJwkFieldNames: Exclude<keyof RsaJwk, 'kty'>[] = ['n', 'e', 'd', 'p', 'q', 'dp', 'dq', 'qi'];

// RSAPrivateKey ::= SEQUENCE { version, n, e, d, p, q, dp, dq, qi }
export const pkcs1PrivateToJwk = (derContent: Uint8Array): RsaJwk => {
	const parts = readChildren(derContent);
	const jwk: RsaJwk = { kty: 'RSA', n: '', e: '' };
	for (let i = 0; i < rsaPrivateKeyJwkFieldNames.length; i++) {
		const name = rsaPrivateKeyJwkFieldNames[i];
		jwk[name] = derIntegerToBase64Url(parts[i + 1]);
	}
	return jwk;
};

// PKCS#8 ::= SEQUENCE { version, AlgorithmIdentifier, OCTET STRING{ RSAPrivateKey } }
export const pkcs8PrivateFromJwk = (jwk: RsaJwk): Uint8Array => {
	const integers = rsaPrivateKeyJwkFieldNames.map(name => derInteger(base64UrlToBytes(jwk[name])));
	const pkcs1 = writeTlv(0x30, concat(derInteger(new Uint8Array([0])), ...integers));
	const algorithmIdentifier = writeTlv(0x30, concat(oidRsaEncryption, derNull));
	return writeTlv(0x30, concat(derInteger(new Uint8Array([0])), algorithmIdentifier, writeTlv(0x04, pkcs1)));
};

export const pkcs8PrivateToJwk = (der: Uint8Array): RsaJwk => {
	// PKCS#8 wraps the PKCS#1 key: SEQUENCE { version, AlgorithmIdentifier, OCTET STRING }.
	// A bare PKCS#1 key starts with an INTEGER version as its first child instead.
	const parts = readChildren(readNode(der, 0).content);
	// PKCS#8 has exactly three children; PKCS#1 (RSAPrivateKey) has nine.
	if (parts.length === 3) {
		return pkcs1PrivateToJwk(readChildren(parts[2])[0]);
	}
	return pkcs1PrivateToJwk(readNode(der, 0).content);
};

// SubjectPublicKeyInfo ::= SEQUENCE { AlgorithmIdentifier, BIT STRING{ RSAPublicKey } }
export const spkiPublicFromJwk = (jwk: RsaJwk): Uint8Array => {
	const rsaPublicKey = writeTlv(0x30, concat(derInteger(base64UrlToBytes(jwk.n)), derInteger(base64UrlToBytes(jwk.e))));
	const algorithmIdentifier = writeTlv(0x30, concat(oidRsaEncryption, derNull));
	// BIT STRING: leading 0x00 marks zero unused trailing bits.
	return writeTlv(0x30, concat(algorithmIdentifier, writeTlv(0x03, concat(new Uint8Array([0]), rsaPublicKey))));
};

export const spkiPublicToJwk = (der: Uint8Array): RsaJwk => {
	const parts = readChildTags(readNode(der, 0).content);
	// A bare PKCS#1 RSAPublicKey is SEQUENCE { INTEGER n, INTEGER e }; a
	// SubjectPublicKeyInfo also starts with a SEQUENCE but its first child is an
	// AlgorithmIdentifier (tag 0x30), not an INTEGER.
	if (parts.length === 2 && parts[0].tag === 0x02) {
		return { kty: 'RSA', n: derIntegerToBase64Url(parts[0].content), e: derIntegerToBase64Url(parts[1].content) };
	}
	// The BIT STRING content starts with a byte holding the number of unused
	// trailing bits, followed by the RSAPublicKey SEQUENCE.
	const rsaPublicKeyContent = readChildren(parts[1].content.subarray(1))[0];
	const integers = readChildren(rsaPublicKeyContent);
	return { kty: 'RSA', n: derIntegerToBase64Url(integers[0]), e: derIntegerToBase64Url(integers[1]) };
};

const pemEncode = (label: string, der: Uint8Array): string => {
	const base64 = Buffer.from(der).toString('base64');
	const lines = base64.match(/.{1,64}/g) ?? [];
	return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----\n`;
};

const pemDecode = (pem: string): Uint8Array => {
	const base64 = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
	return new Uint8Array(Buffer.from(base64, 'base64'));
};

export const jwkPublicToPem = (jwk: RsaJwk): string => pemEncode('PUBLIC KEY', spkiPublicFromJwk(jwk));
export const jwkPrivateToPem = (jwk: RsaJwk): string => pemEncode('PRIVATE KEY', pkcs8PrivateFromJwk(jwk));
export const pemPublicToJwk = (pem: string): RsaJwk => spkiPublicToJwk(pemDecode(pem));
export const pemPrivateToJwk = (pem: string): RsaJwk => pkcs8PrivateToJwk(pemDecode(pem));

// The legacy RsaV1 algorithm stores PKCS#1 PEM, matching react-native-rsa-native
// and node-rsa. cryptoFramework on this device only emits X.509/PKCS#8, so we
// re-encode from the JWK here.
export const jwkPublicToPkcs1Pem = (jwk: RsaJwk): string => {
	const rsaPublicKey = writeTlv(0x30, concat(derInteger(base64UrlToBytes(jwk.n)), derInteger(base64UrlToBytes(jwk.e))));
	return pemEncode('RSA PUBLIC KEY', rsaPublicKey);
};

export const jwkPrivateToPkcs1Pem = (jwk: RsaJwk): string => {
	// RSAPrivateKey ::= SEQUENCE { version, n, e, d, p, q, dp, dq, qi }
	const integers = rsaPrivateKeyJwkFieldNames.map(name => derInteger(base64UrlToBytes(jwk[name])));
	const pkcs1 = writeTlv(0x30, concat(derInteger(new Uint8Array([0])), ...integers));
	return pemEncode('RSA PRIVATE KEY', pkcs1);
};

// Accepts X.509 SPKI or PKCS#1 public PEM and returns PKCS#1 PEM.
export const normalizePublicPem = (pem: string): string => jwkPublicToPkcs1Pem(pemPublicToJwk(pem));
// Accepts PKCS#8 or PKCS#1 private PEM and returns PKCS#1 PEM.
export const normalizePrivatePem = (pem: string): string => jwkPrivateToPkcs1Pem(pemPrivateToJwk(pem));

// cryptoFramework on this device only reliably imports X.509 (public) and
// PKCS#8 (private) PEM, so re-encode to those before crossing the bridge.
export const toX509PublicPem = (pem: string): string => jwkPublicToPem(pemPublicToJwk(pem));
export const toPkcs8PrivatePem = (pem: string): string => jwkPrivateToPem(pemPrivateToJwk(pem));

const keySizeBitsFromJwk = (jwk: RsaJwk): number => base64UrlToBytes(jwk.n).length * 8;

// --- WebCryptoSlice shim ---

// WebCryptoRsa treats keys as opaque CryptoKey objects; we represent them by
// the JWK itself, converting to PEM only at the native boundary.
interface JwkKey { jwk: RsaJwk; kind: 'public' | 'private' }

const asJwkKey = (key: unknown): JwkKey => key as JwkKey;

export const harmonyWebCrypto: WebCryptoSlice = {
	subtle: {
		generateKey: async (algorithm: { modulusLength: number }, _extractable: boolean) => {
			const { publicKey, privateKey } = JSON.parse(
				await nativeRsa.generateKeyPair(algorithm.modulusLength, 'X509', 'PKCS8'),
			) as { publicKey: string; privateKey: string };
			return {
				publicKey: { jwk: pemPublicToJwk(publicKey), kind: 'public' },
				privateKey: { jwk: pemPrivateToJwk(privateKey), kind: 'private' },
			};
		},
		importKey: async (_format: string, keyData: unknown) => {
			return { jwk: keyData as RsaJwk };
		},
		encrypt: async (_algorithm: unknown, key: unknown, data: Uint8Array) => {
			const jwk = asJwkKey(key).jwk;
			const ciphertext = await nativeRsa.oaepEncrypt(
				keySizeBitsFromJwk(jwk), jwkPublicToPem(jwk), Buffer.from(data).toString('base64'),
			);
			return Buffer.from(ciphertext, 'base64');
		},
		decrypt: async (_algorithm: unknown, key: unknown, ciphertext: Uint8Array) => {
			const jwk = asJwkKey(key).jwk;
			const plaintext = await nativeRsa.oaepDecrypt(
				keySizeBitsFromJwk(jwk), jwkPrivateToPem(jwk), Buffer.from(ciphertext).toString('base64'),
			);
			return Buffer.from(plaintext, 'base64');
		},
		exportKey: async (_format: string, key: unknown) => {
			return asJwkKey(key).jwk;
		},
	},
} as unknown as WebCryptoSlice;
