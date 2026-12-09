/*
 * ArkTS implementation of the `JoplinCrypto` TurboModule, backed by the
 * HarmonyOS crypto framework (@ohos.security.cryptoFramework).
 *
 * Hermes on RNOH ships no WebCrypto (`crypto.subtle` / `getRandomValues`) and
 * `react-native-quick-crypto` has no HarmonyOS implementation, so Joplin's E2EE
 * stack would otherwise have no crypto backend. This module exposes just the
 * primitives Joplin's `Crypto` interface needs -- random bytes, SHA digests,
 * PBKDF2 and AES-GCM -- over the RNOH bridge; services/e2ee/crypto.harmony.ts
 * wires them into the `Crypto` interface.
 *
 * Binary data crosses the bridge base64-encoded. The paired C++ half
 * (JoplinCryptoSpec.*) exposes the method names to JS.
 *
 * See docs/harmony-poc.md.
 */
import { UITurboModule } from '@rnoh/react-native-openharmony';
import { cryptoFramework } from '@kit.CryptoArchitectureKit';
import { util } from '@kit.ArkTS';

export class JoplinCryptoTurboModule extends UITurboModule {
	static readonly NAME: string = 'JoplinCrypto';

	private readonly base64 = new util.Base64Helper();

	// AAD is frequently empty; decodeSync rejects an empty string.
	private decode(base64: string): Uint8Array {
		return base64.length > 0 ? this.base64.decodeSync(base64) : new Uint8Array();
	}

	async randomBytes(sizeBytes: number): Promise<string> {
		const random = cryptoFramework.createRandom();
		return this.base64.encodeToStringSync(random.generateRandomSync(sizeBytes).data);
	}

	async digest(algName: string, dataBase64: string): Promise<string> {
		const md = cryptoFramework.createMd(algName);
		md.updateSync({ data: this.decode(dataBase64) });
		return this.base64.encodeToStringSync(md.digestSync().data);
	}

	async pbkdf2(
		password: string,
		saltBase64: string,
		iterations: number,
		keySizeBytes: number,
		kdfAlg: string,
	): Promise<string> {
		const kdf = cryptoFramework.createKdf(kdfAlg);
		const spec: cryptoFramework.PBKDF2Spec = {
			algName: 'PBKDF2',
			password: password,
			salt: this.decode(saltBase64),
			iterations: iterations,
			keySize: keySizeBytes,
		};
		const key = await kdf.generateSecret(spec);
		return this.base64.encodeToStringSync(key.data);
	}

	async aesGcmEncrypt(
		cipherAlg: string,
		symKeyAlg: string,
		keyBase64: string,
		ivBase64: string,
		aadBase64: string,
		plaintextBase64: string,
	): Promise<string> {
		const cipher = cryptoFramework.createCipher(cipherAlg);
		const params: cryptoFramework.GcmParamsSpec = {
			algName: 'GcmParamsSpec',
			iv: { data: this.decode(ivBase64) },
			aad: { data: this.decode(aadBase64) },
			authTag: { data: new Uint8Array() },
		};
		const generator = cryptoFramework.createSymKeyGenerator(symKeyAlg);
		const key = await generator.convertKey({ data: this.decode(keyBase64) });
		await cipher.init(cryptoFramework.CryptoMode.ENCRYPT_MODE, key, params);
		// GCM appends the 16-byte auth tag to the ciphertext, matching the
		// `ciphertext || authTag` layout Joplin expects.
		const output = await cipher.doFinal({ data: this.decode(plaintextBase64) });
		return this.base64.encodeToStringSync(output.data);
	}

	async aesGcmDecrypt(
		cipherAlg: string,
		symKeyAlg: string,
		keyBase64: string,
		ivBase64: string,
		aadBase64: string,
		ciphertextBase64: string,
		authTagLength: number,
	): Promise<string> {
		const combined = this.decode(ciphertextBase64);
		const ciphertext = combined.slice(0, combined.length - authTagLength);
		const authTag = combined.slice(combined.length - authTagLength);
		const cipher = cryptoFramework.createCipher(cipherAlg);
		const params: cryptoFramework.GcmParamsSpec = {
			algName: 'GcmParamsSpec',
			iv: { data: this.decode(ivBase64) },
			aad: { data: this.decode(aadBase64) },
			authTag: { data: authTag },
		};
		const generator = cryptoFramework.createSymKeyGenerator(symKeyAlg);
		const key = await generator.convertKey({ data: this.decode(keyBase64) });
		await cipher.init(cryptoFramework.CryptoMode.DECRYPT_MODE, key, params);
		const output = await cipher.doFinal({ data: ciphertext });
		return this.base64.encodeToStringSync(output.data);
	}
}
