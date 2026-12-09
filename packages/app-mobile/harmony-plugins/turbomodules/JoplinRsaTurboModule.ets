/*
 * ArkTS implementation of the `JoplinRsa` TurboModule, backed by the HarmonyOS
 * crypto framework (@ohos.security.cryptoFramework).
 *
 * Hermes on RNOH has no WebCrypto and `react-native-rsa-native` has no
 * HarmonyOS implementation, so Joplin's E2EE PPK (public/private key) layer
 * would otherwise have no RSA backend. cryptoFramework has no JWK support, so
 * this module works only with PEM keys; the JWK<->DER/PEM conversion and the
 * WebCryptoSlice shim live in services/e2ee/rsaDer.harmony.ts.
 *
 * Keys and binary data cross the bridge as base64/PEM strings. The paired C++
 * half (JoplinRsaSpec.*) exposes the method names to JS.
 *
 * See docs/harmony-poc.md.
 */
import { UITurboModule } from '@rnoh/react-native-openharmony';
import { cryptoFramework } from '@kit.CryptoArchitectureKit';
import { util } from '@kit.ArkTS';

export class JoplinRsaTurboModule extends UITurboModule {
	static readonly NAME: string = 'JoplinRsa';

	private readonly base64 = new util.Base64Helper();

	async generateKeyPair(keySizeBits: number, publicKeyFormat: string, privateKeyFormat: string): Promise<string> {
		const generator = cryptoFramework.createAsyKeyGenerator(`RSA${keySizeBits}`);
		const keyPair = await generator.generateKeyPair();
		return JSON.stringify({
			publicKey: keyPair.pubKey.getEncodedPem(publicKeyFormat),
			privateKey: keyPair.priKey.getEncodedPem(privateKeyFormat),
		});
	}

	async oaepEncrypt(keySizeBits: number, publicKeyPem: string, dataBase64: string): Promise<string> {
		return this.encryptWithCipher(
			`RSA${keySizeBits}|PKCS1_OAEP|SHA256|MGF1_SHA256`, publicKeyPem, dataBase64,
		);
	}

	async oaepDecrypt(keySizeBits: number, privateKeyPem: string, dataBase64: string): Promise<string> {
		return this.decryptWithCipher(
			`RSA${keySizeBits}|PKCS1_OAEP|SHA256|MGF1_SHA256`, privateKeyPem, dataBase64,
		);
	}

	async pkcs1Encrypt(keySizeBits: number, publicKeyPem: string, dataBase64: string): Promise<string> {
		return this.encryptWithCipher(`RSA${keySizeBits}|PKCS1`, publicKeyPem, dataBase64);
	}

	async pkcs1Decrypt(keySizeBits: number, privateKeyPem: string, dataBase64: string): Promise<string> {
		return this.decryptWithCipher(`RSA${keySizeBits}|PKCS1`, privateKeyPem, dataBase64);
	}

	private async encryptWithCipher(transformation: string, publicKeyPem: string, dataBase64: string): Promise<string> {
		const generator = cryptoFramework.createAsyKeyGenerator(transformation.split('|')[0]);
		const keyPair = await generator.convertPemKey(publicKeyPem, null);
		const cipher = cryptoFramework.createCipher(transformation);
		await cipher.init(cryptoFramework.CryptoMode.ENCRYPT_MODE, keyPair.pubKey, null);
		const output = await cipher.doFinal({ data: this.base64.decodeSync(dataBase64) });
		return this.base64.encodeToStringSync(output.data);
	}

	private async decryptWithCipher(transformation: string, privateKeyPem: string, dataBase64: string): Promise<string> {
		const generator = cryptoFramework.createAsyKeyGenerator(transformation.split('|')[0]);
		const keyPair = await generator.convertPemKey(null, privateKeyPem);
		const cipher = cryptoFramework.createCipher(transformation);
		await cipher.init(cryptoFramework.CryptoMode.DECRYPT_MODE, keyPair.priKey, null);
		const output = await cipher.doFinal({ data: this.base64.decodeSync(dataBase64) });
		return this.base64.encodeToStringSync(output.data);
	}
}
