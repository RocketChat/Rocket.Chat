import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';

import type { IUser } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import { register } from 'prom-client';
import sinon from 'sinon';

import { matrixDeviceId } from '../../../../server/lib/messages/matrixDeviceId';
import type * as Lifecycle from './matrixDeviceLifecycle';

describe('Matrix device login lifetime', () => {
	const now = Date.UTC(2026, 8, 24);
	const cutoff = now - 7 * 86_400_000;
	const mxid = '@alice:rc.test';
	const second = '@bob:rc.test';
	const current = matrixDeviceId('current');
	const old = matrixDeviceId('old');
	const retire = sinon.stub();
	const findOneById = sinon.stub();
	const findByUsernames = sinon.stub();
	const directory = new Map<string, string[]>();
	const offline = new Map<string, string>();
	const account = (username: string, ...hashes: string[]) => ({
		username,
		active: true,
		services: { resume: { loginTokens: hashes.map((hashedToken) => ({ hashedToken, when: new Date(now) })) } },
	});
	let users: (Pick<IUser, 'active' | 'services'> & { username: string })[];
	let clock: sinon.SinonFakeTimers;
	let lifecycle: typeof Lifecycle;

	before(async () => {
		mockModel('Users', { findOneById, findByUsernames });
		mockModel('Settings', { getValueById: async () => 7 });
		mock.module('@rocket.chat/federation-matrix', {
			exports: {
				federationSDK: {
					getConfig: () => 'rc.test',
					e2ee: {
						retire,
						async *localDevices(only?: string) {
							for (const [userId, deviceIds] of directory) {
								if (!only || userId === only) yield { userId, deviceIds, dehydratedDeviceId: offline.get(userId) };
							}
						},
					},
				},
			},
		});
		// Isolate the SDK and the server's model registry before binding the reconciler.
		lifecycle = await import('./matrixDeviceLifecycle');
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		clock = sinon.useFakeTimers({ now, toFake: ['Date'] });
		directory.clear();
		offline.clear();
		directory.set(mxid, [current, old]);
		users = [account('alice', 'current')];
		findOneById.reset();
		findOneById.callsFake(async () => users[0] ?? null);
		findByUsernames.reset();
		findByUsernames.callsFake((names: string[]) => ({ toArray: async () => users.filter(({ username }) => names.includes(username)) }));
		retire.reset();
		retire.callsFake(async (userId: string, id: string) => {
			directory.set(userId, directory.get(userId)?.filter((device) => device !== id) ?? []);
		});
	});

	afterEach(() => clock.restore());

	it('retires only removed logins after logout, password change or session termination, not a disconnected but resumable device', async () => {
		directory.set(second, [old]);
		await lifecycle.reconcileMatrixDevices('alice-id');
		await lifecycle.reconcileMatrixDevices('alice-id');
		sinon.assert.calledOnceWithExactly(retire, mxid, old);
		expect(directory.get(mxid)).to.deep.equal([current]);
	});

	it('reconciles all devices after missed logout-all, SSO termination, suspension, deletion or rename', async () => {
		users = [account('alice'), { ...account('bob', 'current'), active: false }];
		directory.set(second, [current]);
		directory.set('@gone:rc.test', [old]);
		await lifecycle.reconcileMatrixDevices();
		expect([...directory.values()]).to.deep.equal([[], [], []]);
	});

	it('keeps dehydrated recipients across logout-all, retiring them on suspension, deletion or rename', async () => {
		users = [account('alice'), { ...account('bob'), active: false }];
		directory.set(second, []);
		directory.set('@gone:rc.test', []);
		offline.set(mxid, 'offline-alice');
		offline.set(second, 'offline-bob');
		offline.set('@gone:rc.test', 'offline-gone');
		await lifecycle.reconcileMatrixDevices();
		expect(retire.args).to.deep.equal([
			[mxid, current],
			[mxid, old],
			[second, 'offline-bob'],
			['@gone:rc.test', 'offline-gone'],
		]);
	});

	it('matches RC expiry including the exact cutoff and legacy millisecond timestamps, excluding personal access tokens', async () => {
		const tokens = [
			{ hashedToken: 'current', when: new Date(cutoff) },
			{ hashedToken: 'old', when: cutoff - 1 },
			{ hashedToken: 'numeric', when: cutoff },
			{ hashedToken: 'pat', type: 'personalAccessToken' },
		];
		directory.set(
			mxid,
			tokens.map(({ hashedToken }) => matrixDeviceId(hashedToken)),
		);
		findByUsernames.returns({ toArray: async () => [{ username: 'alice', active: true, services: { resume: { loginTokens: tokens } } }] });
		await lifecycle.reconcileMatrixDevices();
		expect(directory.get(mxid)).to.deep.equal([current, matrixDeviceId('numeric')]);
	});

	it('keeps an enrolled device through expiry and the token sweep, without authorizing the expired login', async () => {
		const matrixDevice = { userId: mxid, deviceId: current, publicKey: 'key' };
		const tokens = [{ hashedToken: 'current', when: new Date(cutoff - 1), matrixDevice }];
		users = [{ ...account('alice'), services: { resume: { loginTokens: tokens } } }];
		await lifecycle.reconcileMatrixDevices();
		expect(directory.get(mxid)).to.deep.equal([current]);
		expect(await lifecycle.isLiveMatrixDevice('alice-id', mxid, current)).to.equal(false);
		users = [{ ...account('alice'), services: { resume: { matrixSuspended: [matrixDevice] } } }];
		await lifecycle.reconcileMatrixDevices();
		expect(directory.get(mxid)).to.deep.equal([current]);
		expect(await lifecycle.getLiveMatrixUser('alice-id', mxid, current)).to.equal(undefined);
		users = [
			{ ...account('alice'), services: { resume: { loginTokens: [{ ...tokens[0], hashedToken: 'renewed', when: new Date(now) }] } } },
		];
		expect(await lifecycle.getLiveMatrixUser('alice-id', mxid, current)).to.have.property('username', 'alice');
		expect(await lifecycle.getLiveMatrixUser('alice-id', mxid, matrixDeviceId('renewed'))).to.equal(undefined);
		await lifecycle.reconcileMatrixDevices();
		expect(directory.get(mxid)).to.deep.equal([current]);
		users = [account('alice')];
		await lifecycle.reconcileMatrixDevices();
		expect(directory.get(mxid)).to.deep.equal([]);
	});

	it('does not preserve suspended devices after an account is disabled or renamed', async () => {
		const matrixSuspended = [{ userId: mxid, deviceId: current, publicKey: 'key' }];
		users = [
			{ ...account('alice'), active: false, services: { resume: { matrixSuspended } } },
			{ ...account('bob'), services: { resume: { matrixSuspended } } },
		];
		directory.set(second, [current]);
		await lifecycle.reconcileMatrixDevices();
		expect([...directory.values()]).to.deep.equal([[], []]);
	});

	it('rejects upload if the session disappears while registration is in flight', async () => {
		expect(await lifecycle.isLiveMatrixDevice('alice-id', mxid, current)).to.equal(true);
		users = [];
		expect(await lifecycle.isLiveMatrixDevice('alice-id', mxid, current)).to.equal(false);
		sinon.assert.calledOnceWithExactly(retire, mxid, current);
	});

	it('reports a failed post-registration retirement and still rejects the operation', async () => {
		users = [];
		retire.rejects(new Error('unavailable'));
		const counter = 'rocketchat_matrix_retirement_failures_total';
		const initial = (await register.getSingleMetric(counter)?.get())?.values[0].value ?? 0;
		await expect(lifecycle.isLiveMatrixDevice('alice-id', mxid, current)).to.be.rejectedWith('unavailable');
		const updated = await register.getSingleMetric(counter)?.get();
		expect(updated?.values[0].value).to.equal(initial + 1);
	});

	it('does not retire unrelated devices or assume missing logins on a failed authoritative read', async () => {
		directory.set(mxid, [current, 'OTHER']);
		findByUsernames.onFirstCall().returns({
			toArray: async () => {
				throw new Error('unavailable');
			},
		});
		await expect(lifecycle.reconcileMatrixDevices()).to.be.rejectedWith('unavailable');
		await lifecycle.reconcileMatrixDevices();
		sinon.assert.notCalled(retire);
	});

	it('retries failed retirements without blocking another user or revoking a new login', async () => {
		directory.set(second, [old]);
		retire.onFirstCall().rejects(new Error('unavailable'));
		await lifecycle.reconcileMatrixDevices();
		expect(directory.get(second)).to.deep.equal([]);
		expect(directory.get(mxid)).to.deep.equal([current, old]);
		await lifecycle.reconcileMatrixDevices();
		expect(directory.get(mxid)).to.deep.equal([current]);
	});
});
