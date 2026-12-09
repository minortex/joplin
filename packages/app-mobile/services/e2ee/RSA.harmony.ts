// HarmonyOS (RNOH) E2EE PPK (RSA) provider.
//
// Hermes on RNOH has no WebCrypto and `react-native-rsa-native` has no
// HarmonyOS implementation. RsaV2/RsaV3 reuse Joplin's WebCryptoRsa via the
// WebCryptoSlice shim in rsaDer.harmony.ts (backed by the JoplinRsa
// TurboModule); RsaV1 is a small native-backed provider matching
// react-native-rsa-native's PKCS#1 behavior.
//
// buildStartupTasks.ts loads this file on HarmonyOS.
import buildRsaCryptoProvider from '@joplin/lib/services/e2ee/ppk/webCrypto/buildRsaCryptoProvider';
import { CiphertextBuffer, PublicKeyAlgorithm, PublicKeyCrypto, PublicKeyCryptoProvider } from '@joplin/lib/services/e2ee/types';
import { Buffer } from 'buffer';
import { harmonyWebCrypto, nativeRsa, normalizePrivatePem, normalizePublicPem, toPkcs8PrivatePem, toX509PublicPem } from './rsaDer.harmony';

interface PemRsaKeyPair {
	public: string;
	private: string;
	keySizeBits: number;
}

// Matches packages/app-mobile/services/e2ee/RSA.react-native.ts: RsaV1 is
// RSA-PKCS#1-v1.5, keys are PEM, and long data is split into blocks that match
// node-rsa (so existing RsaV1 keys stay compatible across platforms).
const legacyRsa: PublicKeyCrypto = {
	generateKeyPair: async () => {
		const keySize = 2048;
		// RsaV1 keys are PKCS#1 PEM, matching react-native-rsa-native / node-rsa.
		const keys = JSON.parse(await nativeRsa.generateKeyPair(keySize, 'X509', 'PKCS8')) as { publicKey: string; privateKey: string };
		const keyPair = {
			public: normalizePublicPem(keys.publicKey),
			private: normalizePrivatePem(keys.privateKey),
			keySizeBits: keySize,
		};
		return { keyPair, keySize };
	},

	maximumPlaintextLengthBytes: 190,

	loadKeys: async (publicKey: string, privateKey: string, keySizeBits: number): Promise<PemRsaKeyPair> => {
		return { public: publicKey, private: privateKey, keySizeBits };
	},

	encrypt: async (plaintextUtf8: string, rsaKeyPair: PemRsaKeyPair) => {
		const ciphertext = await nativeRsa.pkcs1Encrypt(
			rsaKeyPair.keySizeBits, toX509PublicPem(rsaKeyPair.public), Buffer.from(plaintextUtf8, 'utf8').toString('base64'),
		);
		return Buffer.from(ciphertext, 'base64');
	},

	decrypt: async (ciphertextBuffer: CiphertextBuffer, rsaKeyPair: PemRsaKeyPair): Promise<string> => {
		const maximumEncryptedSize = Math.floor(rsaKeyPair.keySizeBits / 8);

		const decryptBlock = async (block: CiphertextBuffer) => {
			const plaintextBase64 = await nativeRsa.pkcs1Decrypt(
				rsaKeyPair.keySizeBits, toPkcs8PrivatePem(rsaKeyPair.private), Buffer.from(block).toString('base64'),
			);
			// react-native-rsa-native's decrypt returns the plaintext string;
			// the native module returns base64-encoded bytes.
			return Buffer.from(plaintextBase64, 'base64').toString('utf8');
		};

		if (ciphertextBuffer.length > maximumEncryptedSize) {
			const numBlocks = Math.ceil(ciphertextBuffer.length / maximumEncryptedSize);
			const blockSize = maximumEncryptedSize;
			const result: string[] = [];
			for (let i = 0; i < numBlocks; i++) {
				const block = ciphertextBuffer.subarray(i * blockSize, Math.min(ciphertextBuffer.length, (i + 1) * blockSize));
				result.push(await decryptBlock(block as CiphertextBuffer));
			}
			return result.join('');
		}

		return decryptBlock(ciphertextBuffer);
	},

	publicKey: async (rsaKeyPair: PemRsaKeyPair) => rsaKeyPair.public,
	privateKey: async (rsaKeyPair: PemRsaKeyPair) => rsaKeyPair.private,
};

const rsa: PublicKeyCryptoProvider = {
	[PublicKeyAlgorithm.Unknown]: null,
	[PublicKeyAlgorithm.RsaV1]: legacyRsa,
	[PublicKeyAlgorithm.RsaV2]: buildRsaCryptoProvider(PublicKeyAlgorithm.RsaV2, harmonyWebCrypto),
	[PublicKeyAlgorithm.RsaV3]: buildRsaCryptoProvider(PublicKeyAlgorithm.RsaV3, harmonyWebCrypto),
};

export default rsa;
