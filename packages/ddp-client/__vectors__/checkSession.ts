import type { VectorResult } from './checkVectors.js';
import { FakeServer, asReceived, createDevice, messageFrom, roomReady, until, type SessionEntry } from './fakeServer.js';

const expectMessage = async (decrypting: Promise<{ msg: string }>, expected: string) => {
	const { msg } = await decrypting;
	if (msg !== expected) {
		throw new Error(`expected ${expected}, got ${msg}`);
	}
};

/**
 * Two accounts and three devices share an encrypted room, against a server in memory. Has no test runner, so a device can
 * run it too. The key reaches the second account through the session's timer, so this takes up to 10 seconds.
 */
export const checkSession = async (entry: SessionEntry): Promise<VectorResult[]> => {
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

	const server = new FakeServer();
	server.addMember('alice');
	server.addMember('bob');
	const alice = createDevice(entry, server, 'alice');
	const bob = createDevice(entry, server, 'bob');
	const laptop = createDevice(entry, server, 'alice');

	await check('session: new account sends a message', async () => {
		await alice.e2ee.startClient('alice');
		await roomReady(alice.e2ee);
	});
	const fromAlice = async (msg: string) => asReceived(await (await roomReady(alice.e2ee)).encryptMessage(messageFrom('alice', msg)));

	await check('session: member who joins later gets the key', async () => {
		await bob.e2ee.startClient('bob');
		await until(() => bob.records.getSubscription('room')?.E2EKey, 15_000);
		const bobRoom = await roomReady(bob.e2ee);
		await expectMessage(bob.e2ee.decryptMessage(await fromAlice('hello')), 'hello');
		await expectMessage(alice.e2ee.decryptMessage(asReceived(await bobRoom.encryptMessage(messageFrom('bob', 'hi')))), 'hi');
	});

	await check('session: new device unlocks with the password', async () => {
		const password = await alice.e2ee.getPasswordToSave();
		await laptop.e2ee.startClient('alice');
		await laptop.e2ee.unlock(String(password));
		await roomReady(laptop.e2ee);
		await expectMessage(laptop.e2ee.decryptMessage(await fromAlice('again')), 'again');
	});

	await check('session: logout removes the keys', async () => {
		[alice, bob, laptop].forEach(({ logout }) => logout());
		await until(() => ![alice, bob, laptop].some(({ stored }) => stored.size));
	});

	return results;
};
