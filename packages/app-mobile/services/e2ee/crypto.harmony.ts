// HarmonyOS (RNOH) E2EE crypto backend.
//
// Hermes on RNOH ships no WebCrypto and `react-native-quick-crypto` has no
// HarmonyOS implementation, so the default services/e2ee/crypto.ts (built on
// quick-crypto) cannot load here. This module implements the same `Crypto`
// interface on top of the `JoplinCrypto` TurboModule
// (harmony-plugins/turbomodules/JoplinCryptoTurboModule.ets), which wraps the
// system @ohos.security.cryptoFramework.
//
// utils/shim-init-react/index.ts loads this file on HarmonyOS.
import {
	Crypto,
	CryptoBuffer,
	CryptoBufferEncoding,
	CipherAlgorithm,
	Digest,
	EncryptionResult,
	EncryptionParameters,
} from '@joplin/lib/services/e2ee/types';
import { Buffer } from 'buffer';
import { TurboModuleRegistry } from 'react-native';
import {
	generateNonce as generateNonceShared,
	increaseNonce as increaseNonceShared,
	setRandomBytesImplementation,
} from '@joplin/lib/services/e2ee/cryptoShared';

interface JoplinCryptoModule {
	randomBytes(sizeBytes: number): Promise<string>;
	digest(algName: string, dataBase64: string): Promise<string>;
	pbkdf2(password: string, saltBase64: string, iterations: number, keySizeBytes: number, kdfAlg: string): Promise<string>;
	aesGcmEncrypt(cipherAlg: string, symKeyAlg: string, keyBase64: string, ivBase64: string, aadBase64: string, plaintextBase64: string): Promise<string>;
	aesGcmDecrypt(cipherAlg: string, symKeyAlg: string, keyBase64: string, ivBase64: string, aadBase64: string, ciphertextBase64: string, authTagLength: number): Promise<string>;
}

const nativeCrypto = TurboModuleRegistry.get('JoplinCrypto') as unknown as JoplinCryptoModule;

// cryptoFramework names digests without the hyphen used by the WebCrypto enum.
const digestNameMap: Record<Digest, string> = {
	[Digest.sha1]: 'SHA1',
	[Digest.sha256]: 'SHA256',
	[Digest.sha384]: 'SHA384',
	[Digest.sha512]: 'SHA512',
};

const cipherNameMap: Record<CipherAlgorithm, { cipher: string; key: string }> = {
	[CipherAlgorithm.AES_128_GCM]: { cipher: 'AES128|GCM|NoPadding', key: 'AES128' },
	[CipherAlgorithm.AES_192_GCM]: { cipher: 'AES192|GCM|NoPadding', key: 'AES192' },
	[CipherAlgorithm.AES_256_GCM]: { cipher: 'AES256|GCM|NoPadding', key: 'AES256' },
};

const toBase64 = (value: Uint8Array): string => {
	return Buffer.from(value.buffer, value.byteOffset, value.byteLength).toString('base64');
};

const fromBase64 = (value: string): CryptoBuffer => {
	return Buffer.from(value, 'base64') as unknown as CryptoBuffer;
};

const crypto: Crypto = {
	randomBytes: async (size: number) => {
		return fromBase64(await nativeCrypto.randomBytes(size));
	},

	digest: async (algorithm: Digest, data: Uint8Array) => {
		return fromBase64(await nativeCrypto.digest(digestNameMap[algorithm], toBase64(data)));
	},

	encrypt: async (password: string, salt: CryptoBuffer, data: CryptoBuffer, encryptionParameters: EncryptionParameters) => {
		const result: EncryptionResult = {
			salt: crypto.bufferToString(salt, 'base64'),
			iv: '',
			ct: '',
		};

		// 96-bit IV, as recommended by NIST SP 800-38D for GCM.
		const iv = await crypto.randomBytes(12);
		const { cipher, key } = cipherNameMap[encryptionParameters.cipherAlgorithm];
		const keyBase64 = await nativeCrypto.pbkdf2(
			password,
			toBase64(salt),
			encryptionParameters.iterationCount,
			encryptionParameters.keyLength,
			`PBKDF2|${digestNameMap[encryptionParameters.digestAlgorithm]}`,
		);
		const ct = await nativeCrypto.aesGcmEncrypt(
			cipher,
			key,
			keyBase64,
			toBase64(iv),
			toBase64(encryptionParameters.associatedData),
			toBase64(data),
		);

		result.iv = crypto.bufferToString(iv, 'base64');
		result.ct = ct;

		return result;
	},

	decrypt: async (password: string, data: EncryptionResult, encryptionParameters: EncryptionParameters) => {
		const { cipher, key } = cipherNameMap[encryptionParameters.cipherAlgorithm];
		const keyBase64 = await nativeCrypto.pbkdf2(
			password,
			data.salt,
			encryptionParameters.iterationCount,
			encryptionParameters.keyLength,
			`PBKDF2|${digestNameMap[encryptionParameters.digestAlgorithm]}`,
		);
		const plaintextBase64 = await nativeCrypto.aesGcmDecrypt(
			cipher,
			key,
			keyBase64,
			data.iv,
			toBase64(encryptionParameters.associatedData),
			data.ct,
			encryptionParameters.authTagLength,
		);

		return fromBase64(plaintextBase64);
	},

	encryptString: async (password: string, salt: CryptoBuffer, data: string, encoding: CryptoBufferEncoding, encryptionParameters: EncryptionParameters) => {
		return crypto.encrypt(password, salt, new Uint8Array(Buffer.from(data, encoding)), encryptionParameters);
	},

	bufferToString: (buffer: CryptoBuffer, encoding: CryptoBufferEncoding) => {
		return Buffer.from(buffer.buffer, buffer.byteOffset, buffer.byteLength).toString(encoding);
	},

	generateNonce: generateNonceShared,

	increaseNonce: increaseNonceShared,
};

setRandomBytesImplementation(crypto.randomBytes);

export default crypto;
