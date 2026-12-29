import vectors from './vectors.json' with { type: 'json' };

type CryptoProvider = import('../src/e2ee/index.js').CryptoProvider;
type Entry = typeof import('../src/e2ee/index.js');
// The built entry declares its own classes, whose private fields make them different types from the source's.
type E2EE = Pick<
	Entry,
	| 'Aes'
	| 'Rsa'
	| 'Binary'
	| 'PrefixedBase64'
	| 'decodeEncryptedContent'
	| 'decryptFile'
	| 'encryptAESCTR'
	| 'encryptFile'
	| 'generatePassphrase'
	| 'sha256HashFromArrayBuffer'
> & {
	RoomCipher: new (
		options: ConstructorParameters<Entry['RoomCipher']>[0],
	) => Pick<InstanceType<Entry['RoomCipher']>, 'createKey' | 'decrypt' | 'encrypt' | 'importKey' | 'importOldKeys' | 'wrapKeyFor'>;
	Keychain: new (userId: string) => Pick<InstanceType<Entry['Keychain']>, 'decryptKey' | 'encryptKey'>;
};

export type VectorResult = { name: string; ms: number; error?: string };

const expectEqual = (actual: unknown, expected: unknown) => {
	if (actual !== expected) {
		throw new Error(`expected ${String(expected).slice(0, 80)}, got ${String(actual).slice(0, 80)}`);
	}
};

/** Runs every compatibility vector and round trip on the given build of the E2EE entry, with no test runner, so a device can run it too. */
export const checkVectors = async (
	{
		Aes,
		Rsa,
		Binary,
		Keychain,
		PrefixedBase64,
		RoomCipher,
		decodeEncryptedContent,
		decryptFile,
		encryptAESCTR,
		encryptFile,
		generatePassphrase,
		sha256HashFromArrayBuffer,
	}: E2EE,
	{ subtle }: CryptoProvider,
): Promise<VectorResult[]> => {
	const results: VectorResult[] = [];
	const check = async (name: string, run: () => Promise<void>) => {
		const start = Date.now();
		try {
			await run();
			results.push({ name, ms: Date.now() - start });
		} catch (error) {
			results.push({ name, ms: Date.now() - start, error: String(error) });
		}
	};

	for (const { name, userId, persisted, passphrase, privateKey } of vectors.backups) {
		await check(`backup ${name}`, async () => {
			expectEqual(await new Keychain(userId).decryptKey(persisted, passphrase), privateKey);
		});
	}

	const [, account] = vectors.backups;

	await check('backup round trip', async () => {
		const keychain = new Keychain(account.userId);
		const persisted = JSON.stringify(await keychain.encryptKey(account.privateKey, account.passphrase));
		expectEqual(await keychain.decryptKey(persisted, account.passphrase), account.privateKey);
	});

	await check('backup refuses a wrong passphrase', async () => {
		const opened = await new Keychain(account.userId).decryptKey(account.persisted, 'wrong').then(
			() => true,
			() => false,
		);
		expectEqual(opened, false);
	});

	const unwrap = async (wrapped: string) => {
		const [kid, data] = PrefixedBase64.decode(wrapped);
		const privateKey = await Rsa.importPrivateKey(JSON.parse(account.privateKey));
		return { kid, exported: Binary.encode((await Rsa.decrypt(privateKey, data)).buffer) };
	};

	for (const room of vectors.rooms) {
		await check(`room key ${room.name}`, async () => {
			const { kid, exported } = await unwrap(room.wrapped);
			expectEqual(kid, room.kid);
			expectEqual(JSON.parse(exported).k, room.key.k);
		});

		for (const { name, content, plaintext } of room.messages) {
			await check(`message ${name}`, async () => {
				const key = await Aes.importKey(room.key as Parameters<typeof Aes.importKey>[0]);
				expectEqual(await Aes.decrypt(key, decodeEncryptedContent(content as Parameters<typeof decodeEncryptedContent>[0])), plaintext);
			});
		}
	}

	await check('new account, room key and message round trip', async () => {
		const pair = await Rsa.generate();
		const publicKey = await Rsa.importPublicKey(await Rsa.exportPublicKey(pair.publicKey));
		const privateKey = await Rsa.importPrivateKey(await Rsa.exportPrivateKey(pair.privateKey));

		const roomKey = JSON.stringify(await Aes.exportJwk(await Aes.generate()));
		const wrapped = PrefixedBase64.encode(['kid', await Rsa.encrypt(publicKey, Binary.decode(roomKey))]);
		const [, data] = PrefixedBase64.decode(wrapped);
		const unwrapped = Binary.encode((await Rsa.decrypt(privateKey, data)).buffer);
		expectEqual(unwrapped, roomKey);

		const key = await Aes.importKey(JSON.parse(unwrapped));
		expectEqual(await Aes.decrypt(key, await Aes.encrypt(key, new TextEncoder().encode('olá 👋'))), 'olá 👋');
	});

	await check('room cipher reads with the current and the previous key', async () => {
		const [previous, current] = vectors.rooms;
		const privateKey = await Rsa.importPrivateKey(JSON.parse(account.privateKey));
		const cipher = new RoomCipher({ getPrivateKey: () => privateKey });
		expectEqual(await cipher.importKey(current.wrapped), true);
		await cipher.importOldKeys([{ e2eKeyId: previous.kid, ts: new Date(), E2EKey: previous.wrapped }]);

		for (const { content, plaintext } of [previous.messages[0], current.messages[0]]) {
			const { content: decrypted } = await cipher.decrypt(content as Parameters<typeof cipher.decrypt>[0]);
			expectEqual(decrypted?.msg, JSON.parse(plaintext).msg);
		}
	});

	await check('room cipher round trip with another member', async () => {
		const { publicKey, privateKey } = await Rsa.generate();
		const sender = new RoomCipher({ getPrivateKey: () => undefined });
		const receiver = new RoomCipher({ getPrivateKey: () => privateKey });
		await sender.createKey();
		await receiver.importKey(await sender.wrapKeyFor(JSON.stringify(await Rsa.exportPublicKey(publicKey))));
		expectEqual((await receiver.decrypt(await sender.encrypt({ msg: 'olá 👋' }))).content?.msg, 'olá 👋');
	});

	await check('file round trip', async () => {
		const encrypted = await encryptFile(Binary.decode('file content'), 'name.txt');
		expectEqual(Binary.encode(await decryptFile(encrypted.bytes, encrypted)), 'file content');
	});

	await check('file', async () => {
		const { file } = vectors;
		const plaintext = Binary.decode(atob(file.plaintext));
		const key = await subtle.importKey('jwk', file.key, { name: 'AES-CTR' }, true, ['encrypt', 'decrypt']);
		const encrypted = await encryptAESCTR(Binary.decode(atob(file.iv)), key, plaintext);
		expectEqual(btoa(Binary.encode(encrypted)), file.ciphertext);
		expectEqual(await sha256HashFromArrayBuffer(plaintext), file.sha256);
	});

	await check('passphrase', async () => {
		expectEqual((await generatePassphrase()).split(' ').length, 12);
	});

	return results;
};
