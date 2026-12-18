import { after, before, describe, it } from 'node:test';

import type { IUser } from '@rocket.chat/core-typings';
import { expect } from 'chai';

import { api, apiUrl, credentials, getCredentials, request } from '../../data/api-data';
import { retry } from '../../data/retry';
import { password } from '../../data/user';
import type { TestUser } from '../../data/users.helper';
import { createUser, deleteUser, login } from '../../data/users.helper';
import { IS_EE } from '../../e2e/config/constants';

type DdpSession = { id: string; closed: Promise<void> };

const sockets: WebSocket[] = [];

const openDdpSession = (authToken: string) =>
	new Promise<DdpSession>((resolve, reject) => {
		const socket = new WebSocket(`${apiUrl.replace(/^http/, 'ws')}/websocket`);
		sockets.push(socket);
		const closed = new Promise<void>((resolveClosed) => socket.addEventListener('close', () => resolveClosed()));
		let id = '';
		socket.addEventListener('open', () => socket.send(JSON.stringify({ msg: 'connect', version: '1', support: ['1'] })));
		socket.addEventListener('error', () => reject(new Error('the DDP socket failed')));
		socket.addEventListener('message', ({ data }) => {
			const message = JSON.parse(String(data));
			if (message.msg === 'ping') {
				socket.send(JSON.stringify({ msg: 'pong' }));
			}
			if (message.msg === 'connected') {
				id = message.session;
				socket.send(JSON.stringify({ msg: 'method', id: 'login', method: 'login', params: [{ resume: authToken }] }));
			}
			if (message.msg === 'result' && message.id === 'login') {
				if (message.error) {
					reject(new Error(`login failed: ${message.error.reason}`));
					return;
				}
				resolve({ id, closed });
			}
		});
	});

const closesWithin = (session: DdpSession, ms: number) =>
	Promise.race([session.closed.then(() => true), new Promise<boolean>((resolve) => setTimeout(() => resolve(false), ms))]);

describe('[Forced logout of DDP sessions]', () => {
	let user: TestUser<IUser>;

	const openUserSession = async () => openDdpSession((await login(user.username, password))['X-Auth-Token']);

	before((_t, done) => getCredentials(done));

	before(async () => {
		user = await createUser();
	});

	after(async () => {
		sockets.forEach((socket) => socket.close());
		await deleteUser(user);
	});

	(IS_EE ? it : it.skip)('closes only the session an admin logs out', async () => {
		const target = await openUserSession();
		const other = await openUserSession();

		await retry(
			'the session record is written after the login answers',
			async () => {
				await request.get(api('sessions/info.admin')).set(credentials).query({ sessionId: target.id }).expect(200);
			},
			{ retries: 20, delayMs: 250 },
		);

		await request.post(api('sessions/logout')).set(credentials).send({ sessionId: target.id }).expect(200);

		expect(await closesWithin(target, 5000)).to.equal(true);
		expect(await closesWithin(other, 500)).to.equal(false);
	});

	it('closes every session of a user whose E2E key an admin resets', async () => {
		const first = await openUserSession();
		const second = await openUserSession();

		await request.post(api('users.resetE2EKey')).set(credentials).send({ userId: user._id }).expect(200);

		expect(await closesWithin(first, 5000)).to.equal(true);
		expect(await closesWithin(second, 5000)).to.equal(true);
	});
});
