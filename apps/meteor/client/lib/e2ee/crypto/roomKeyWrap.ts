import { Base64 } from '@rocket.chat/base64';

import { PrefixedBase64 } from '../prefixed';
import * as Rsa from './rsa';

const isHpkeSuite = (suite: unknown) => suite === 'hpke-p521' || suite === 'hpke-xwing';
type HpkeSuite = 'hpke-p521' | 'hpke-xwing';

const createHpke = async (suite: HpkeSuite) => {
	const { Aes256Gcm, CipherSuite, DhkemP521HkdfSha512, HkdfSha256, HkdfSha512 } = await import('@hpke/core');
	if (suite === 'hpke-p521') {
		return new CipherSuite({ kem: new DhkemP521HkdfSha512(), kdf: new HkdfSha512(), aead: new Aes256Gcm() });
	}

	const { XWing } = await import('@hpke/hybridkem-x-wing');
	return new CipherSuite({ kem: new XWing(), kdf: new HkdfSha256(), aead: new Aes256Gcm() });
};

type HpkeKey = {
	suite: HpkeSuite;
	hpke: Awaited<ReturnType<typeof createHpke>>;
	key: CryptoKey;
};

type PublicKey = Rsa.PublicKey | HpkeKey;
export type PrivateKey = Rsa.PrivateKey | HpkeKey;

const importHpke = async (serialized: { suite: HpkeSuite; key: string }, isPublic: boolean): Promise<HpkeKey> => {
	const { suite } = serialized;
	const hpke = await createHpke(suite);
	return { suite, hpke, key: await hpke.kem.importKey('raw', Base64.decode(serialized.key).buffer, isPublic) };
};

const parseHpkeKey = (value: unknown): { suite: HpkeSuite; key: string } | undefined => {
	if (typeof value !== 'object' || value === null || !('suite' in value)) {
		return;
	}

	if (!isHpkeSuite(value.suite) || !('key' in value) || typeof value.key !== 'string') {
		throw new Error('Invalid HPKE account key');
	}
	return { suite: value.suite, key: value.key };
};

export const importPublicKey = async (serialized: string): Promise<PublicKey> => {
	const parsed: unknown = JSON.parse(serialized);
	const hpke = parseHpkeKey(parsed);
	return hpke ? importHpke(hpke, true) : Rsa.importPublicKey(parsed as Rsa.IPublicJwk);
};

export const importPrivateKey = async (serialized: string): Promise<PrivateKey> => {
	const parsed: unknown = JSON.parse(serialized);
	const hpke = parseHpkeKey(parsed);
	return hpke ? importHpke(hpke, false) : Rsa.importPrivateKey(parsed as Rsa.IPrivateJwk);
};

export const generate = async (suite: unknown = 'rsa-2048') => {
	if (suite === 'rsa-2048' || suite === 'rsa-4096') {
		const { publicKey, privateKey } = await Rsa.generate(suite === 'rsa-4096' ? 4096 : 2048);
		return {
			publicKey: JSON.stringify(await Rsa.exportPublicKey(publicKey)),
			privateKey: JSON.stringify(await Rsa.exportPrivateKey(privateKey)),
		};
	}

	if (!isHpkeSuite(suite)) {
		throw new Error('Unsupported E2EE key wrapping suite');
	}

	const hpke = await createHpke(suite);
	const { publicKey, privateKey } = await hpke.kem.generateKeyPair();
	return {
		publicKey: JSON.stringify({ suite, key: Base64.encode(new Uint8Array(await hpke.kem.serializePublicKey(publicKey))) }),
		privateKey: JSON.stringify({ suite, key: Base64.encode(new Uint8Array(await hpke.kem.serializePrivateKey(privateKey))) }),
	};
};

// Legacy values are kid + base64(RSA-2048 ciphertext). New suites use a tagged envelope.
const envelopePrefix = 'rc.e2ee.wrap.v1:';
const encoder = new TextEncoder();
const info = encoder.encode('Rocket.Chat E2EE room key wrap v1');
const associatedData = (roomId: string, kid: string) => encoder.encode(JSON.stringify([roomId, kid]));

export const wrap = async (recipient: PublicKey, roomId: string, kid: string, plaintext: ArrayBuffer): Promise<string> => {
	if ('suite' in recipient) {
		const { enc, ct } = await recipient.hpke.seal({ recipientPublicKey: recipient.key, info }, plaintext, associatedData(roomId, kid));
		return envelopePrefix + JSON.stringify([recipient.suite, kid, Base64.encode(new Uint8Array(enc)), Base64.encode(new Uint8Array(ct))]);
	}

	if (recipient.algorithm.modulusLength === 4096) {
		const ciphertext = await Rsa.encrypt(recipient, plaintext, associatedData(roomId, kid));
		return envelopePrefix + JSON.stringify(['rsa-4096', kid, Base64.encode(ciphertext)]);
	}

	return PrefixedBase64.encode([kid, await Rsa.encrypt(recipient, plaintext)]);
};

export const unwrap = async (
	recipient: PrivateKey,
	roomId: string,
	wrapped: string,
	expectedKeyId?: string,
): Promise<[kid: string, plaintext: Uint8Array<ArrayBuffer>]> => {
	if (!wrapped.startsWith(envelopePrefix)) {
		if ('suite' in recipient || recipient.algorithm.modulusLength !== 2048) {
			throw new Error('Unexpected legacy E2EE room key');
		}
		const [kid, ciphertext] = PrefixedBase64.decode(wrapped);
		if (expectedKeyId && kid !== expectedKeyId) {
			throw new Error('Unexpected E2EE room key ID');
		}
		return [kid, await Rsa.decrypt(recipient, ciphertext)];
	}

	const envelope: unknown = JSON.parse(wrapped.slice(envelopePrefix.length));
	if (!Array.isArray(envelope)) {
		throw new Error('Invalid E2EE room key envelope');
	}
	const [suite, kid, data, ciphertext]: unknown[] = envelope;
	if (typeof kid !== 'string' || !kid || typeof data !== 'string') {
		throw new Error('Invalid E2EE room key envelope');
	}
	if (expectedKeyId && kid !== expectedKeyId) {
		throw new Error('Unexpected E2EE room key ID');
	}

	if ('suite' in recipient) {
		if (suite !== recipient.suite || envelope.length !== 4 || typeof ciphertext !== 'string') {
			throw new Error('Unexpected HPKE room key suite');
		}
		const plaintext = await recipient.hpke.open(
			{ recipientKey: recipient.key, info, enc: Base64.decode(data) },
			Base64.decode(ciphertext),
			associatedData(roomId, kid),
		);
		return [kid, new Uint8Array(plaintext)];
	}

	if (suite !== 'rsa-4096' || envelope.length !== 3 || recipient.algorithm.modulusLength !== 4096) {
		throw new Error('Unexpected RSA room key suite');
	}

	return [kid, await Rsa.decrypt(recipient, Base64.decode(data), associatedData(roomId, kid))];
};
