import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { fakeCursor, mockModel } from '@rocket.chat/models/testing';
import { hiddenIds, isHiddenFor } from '@rocket.chat/streamer';
import { expect } from 'chai';
import EJSON from 'ejson';
import sinon from 'sinon';

const sandbox = sinon.createSandbox();
let StatusVisibilityService: typeof import('./service').StatusVisibilityService;

const settingValues: Record<string, unknown> = {};
const broadcast = sandbox.stub<[...args: unknown[]], Promise<void>>();
const findPresenceUsersByIds = sandbox.stub();
const findWithStatusVisibilityConfig = sandbox.stub();
const findPresenceDisabledByAdmin = sandbox.stub();
const findUsersNotOffline = sandbox.stub();

const flush = () => new Promise((resolve) => setImmediate(resolve));
const blocking = (id: string, blocked: string[]) => ({ _id: id, settings: { preferences: { statusVisibilityDenied: blocked } } });
const hiddenFrom = async (service: InstanceType<typeof StatusVisibilityService>, viewer: string | null) => {
	const scope = await service.getHiddenFrom(viewer);
	return scope.hideAll ? 'ALL' : hiddenIds(scope).sort();
};

describe('status visibility service', () => {
	before(async () => {
		mock.module('@rocket.chat/core-services', {
			exports: {
				api: { broadcast },
				Settings: { get: async (key: string) => settingValues[key] },
				ServiceClassInternal: class {
					onSettingChanged() {
						// no-op
					}

					onEvent() {
						// no-op
					}
				},
			},
		});
		mockModel('Users', {
			findPresenceUsersByIds,
			findWithStatusVisibilityConfig,
			findPresenceDisabledByAdmin,
			findUsersNotOffline,
		});
		({ StatusVisibilityService } = await import('./service'));
	});
	after(() => mock.restoreAll());

	let service: InstanceType<typeof StatusVisibilityService>;

	beforeEach(async () => {
		sandbox.reset();
		settingValues.Accounts_StatusVisibility_Enabled = true;
		settingValues.Accounts_StatusVisibility_Admin_Enabled = true;
		settingValues.Accounts_UserStatus_Enabled = true;
		broadcast.resolves(undefined);
		findPresenceUsersByIds.returns(fakeCursor([]));
		findWithStatusVisibilityConfig.returns(fakeCursor([]));
		findPresenceDisabledByAdmin.returns(fakeCursor([]));
		findUsersNotOffline.returns(fakeCursor([]));
		service = new StatusVisibilityService();
		await service.refresh();
	});

	it('hides a target from the viewers they blocked, and only from them', async () => {
		findWithStatusVisibilityConfig.returns(fakeCursor([blocking('ana', ['bruno'])]));
		await service.refresh();

		expect(await hiddenFrom(service, 'bruno')).to.deep.equal(['ana']);
		expect(await hiddenFrom(service, 'carla')).to.deep.equal([]);
	});

	it('never hides a target from themselves nor from an anonymous viewer', async () => {
		findWithStatusVisibilityConfig.returns(fakeCursor([blocking('ana', ['ana', 'bruno'])]));
		await service.refresh();

		expect(await hiddenFrom(service, 'ana')).to.deep.equal([]);
		expect(await hiddenFrom(service, null)).to.deep.equal([]);
	});

	it('drops an entry when a targeted refresh finds the block list gone', async () => {
		findWithStatusVisibilityConfig.returns(fakeCursor([blocking('ana', ['bruno'])]));
		await service.refresh(['ana']);
		expect(await hiddenFrom(service, 'bruno')).to.deep.equal(['ana']);

		findWithStatusVisibilityConfig.returns(fakeCursor([]));
		findPresenceUsersByIds.returns(fakeCursor([{ _id: 'ana' }]));
		const affected = await service.refresh(['ana']);

		expect(await hiddenFrom(service, 'bruno')).to.deep.equal([]);
		expect(affected.map(({ _id }) => _id)).to.deep.equal(['ana']);
	});

	it('lists users with an active block list as restricted, only while the feature is on', async () => {
		findWithStatusVisibilityConfig.returns(fakeCursor([blocking('ana', ['bruno'])]));
		await service.refresh();

		expect(await service.getRestrictedUsers()).to.deep.equal(['ana']);

		settingValues.Accounts_StatusVisibility_Enabled = false;
		await service.refresh();

		expect(await service.getRestrictedUsers()).to.deep.equal([]);
	});

	it('reports the viewers on both sides of a block list change', async () => {
		findWithStatusVisibilityConfig.returns(fakeCursor([blocking('ana', ['bruno'])]));
		await service.refresh();

		findWithStatusVisibilityConfig.returns(fakeCursor([blocking('ana', ['carla'])]));
		await service.invalidate(['ana']);

		const [, payload] = broadcast.args.at(-1) as [string, { viewers?: string[] }];

		expect(payload.viewers?.sort()).to.deep.equal(['bruno', 'carla']);
	});

	it('leaves the viewers unscoped when the whole mirror is invalidated', async () => {
		await service.invalidate();

		const [, payload] = broadcast.args.at(-1) as [string, { viewers?: string[] }];

		expect(payload.viewers).to.be.undefined;
	});

	it('clears everything when the setting is off and reports who became visible', async () => {
		findWithStatusVisibilityConfig.returns(fakeCursor([blocking('ana', ['bruno'])]));
		await service.refresh();

		settingValues.Accounts_StatusVisibility_Enabled = false;
		findPresenceUsersByIds.returns(fakeCursor([{ _id: 'ana' }]));
		const affected = await service.refresh();

		expect(affected.map(({ _id }) => _id)).to.deep.equal(['ana']);
		expect(await hiddenFrom(service, 'bruno')).to.deep.equal([]);
	});

	it('reports every user whose visibility may have changed, configured before or after', async () => {
		findWithStatusVisibilityConfig.returns(fakeCursor([blocking('ana', ['bruno'])]));
		await service.refresh();

		findWithStatusVisibilityConfig.returns(fakeCursor([blocking('carla', ['bruno'])]));
		findPresenceUsersByIds.returns(fakeCursor([{ _id: 'ana' }]));
		const affected = await service.refresh();

		expect(affected.map(({ _id }) => _id).sort()).to.deep.equal(['ana', 'carla']);
	});

	it('applies overlapping refreshes in order, so an older read never wins', async () => {
		const reads: Array<(users: object[]) => void> = [];
		findWithStatusVisibilityConfig.callsFake(() => ({
			toArray: () => new Promise((resolve) => reads.push(resolve as (users: object[]) => void)),
		}));

		const stale = service.refresh();
		const fresh = service.refresh(['ana']);

		await flush();
		expect(reads).to.have.lengthOf(1);
		reads[0]([]);
		await stale;

		await flush();
		expect(reads).to.have.lengthOf(2);
		reads[1]([blocking('ana', ['bruno'])]);
		await fresh;

		expect(await hiddenFrom(service, 'bruno')).to.deep.equal(['ana']);
	});

	it('lists who hid their status from a given viewer', async () => {
		findWithStatusVisibilityConfig.returns(fakeCursor([blocking('ana', ['bruno']), blocking('carla', ['bruno', 'diego'])]));
		await service.refresh();

		expect(await hiddenFrom(service, 'bruno')).to.deep.equal(['ana', 'carla']);
		expect(await hiddenFrom(service, 'diego')).to.deep.equal(['carla']);
		expect(await hiddenFrom(service, 'elena')).to.deep.equal([]);
	});

	it('hides an admin-disabled user from every viewer, including one they never blocked', async () => {
		findPresenceDisabledByAdmin.returns(fakeCursor([{ _id: 'ana' }]));
		await service.refresh();

		expect(await hiddenFrom(service, 'bruno')).to.deep.equal(['ana']);
		expect(await hiddenFrom(service, 'carla')).to.deep.equal(['ana']);
		expect(await service.isPresenceDisabledFor('ana')).to.equal(true);
		expect(await service.isPresenceDisabledFor('bruno')).to.equal(false);
	});

	it('keeps the admin axis live while the per-user setting is off', async () => {
		settingValues.Accounts_StatusVisibility_Enabled = false;
		findPresenceDisabledByAdmin.returns(fakeCursor([{ _id: 'ana' }]));
		await service.refresh();

		expect(await hiddenFrom(service, 'bruno')).to.deep.equal(['ana']);
	});

	it('hides an admin-disabled user from an anonymous viewer too', async () => {
		findPresenceDisabledByAdmin.returns(fakeCursor([{ _id: 'ana' }]));
		await service.refresh();

		expect(await hiddenFrom(service, null)).to.deep.equal(['ana']);
	});

	it('unions both axes without repeating a target hidden by each', async () => {
		findWithStatusVisibilityConfig.returns(fakeCursor([blocking('ana', ['bruno']), blocking('carla', ['bruno'])]));
		findPresenceDisabledByAdmin.returns(fakeCursor([{ _id: 'ana' }, { _id: 'diego' }]));
		await service.refresh();

		expect(await hiddenFrom(service, 'bruno')).to.deep.equal(['ana', 'carla', 'diego']);
	});

	it('returns a scope that survives the broker transport to a remote streamer', async () => {
		findWithStatusVisibilityConfig.returns(fakeCursor([blocking('carla', ['bruno'])]));
		findPresenceDisabledByAdmin.returns(fakeCursor([{ _id: 'ana' }]));
		await service.refresh();

		for (const viewer of ['bruno', 'dora']) {
			const transported = EJSON.parse(EJSON.stringify(await service.getHiddenFrom(viewer)));

			expect(isHiddenFor(transported, 'ana')).to.equal(true);
		}
	});

	it('flags an admin-disabled user as restricted for the sync broadcast gate', async () => {
		findPresenceDisabledByAdmin.returns(fakeCursor([{ _id: 'ana' }]));
		await service.refresh();

		expect((await service.getRestrictedUsers()).sort()).to.deep.equal(['ana']);
	});

	it('returns a user the admin just disabled among the affected users, so the listener can correct clients', async () => {
		findPresenceDisabledByAdmin.returns(fakeCursor([{ _id: 'ana' }]));

		const affected = await service.refresh(['ana']);

		expect(affected.map(({ _id }) => _id)).to.deep.equal(['ana']);
	});

	it('still reports an admin-disabled target on a repeated refresh, since the listener refreshes again', async () => {
		findPresenceDisabledByAdmin.returns(fakeCursor([{ _id: 'ana' }]));
		await service.refresh(['ana']);

		const affected = await service.refresh(['ana']);

		expect(affected.map(({ _id }) => _id)).to.deep.equal(['ana']);
	});

	it('does not report a target twice when it is both newly disabled and configured', async () => {
		findPresenceDisabledByAdmin.returns(fakeCursor([{ _id: 'ana' }]));
		findWithStatusVisibilityConfig.returns(fakeCursor([blocking('ana', ['bruno'])]));
		findPresenceUsersByIds.returns(fakeCursor([{ _id: 'ana' }]));

		const affected = await service.refresh(['ana']);

		expect(affected.map(({ _id }) => _id)).to.deep.equal(['ana']);
	});

	it('rebroadcasts a user the admin re-enabled, so they do not stay stuck offline', async () => {
		findPresenceDisabledByAdmin.returns(fakeCursor([{ _id: 'ana' }]));
		await service.refresh();

		findPresenceDisabledByAdmin.returns(fakeCursor([]));
		findPresenceUsersByIds.returns(fakeCursor([{ _id: 'ana' }]));
		const affected = await service.refresh(['ana']);

		expect(await hiddenFrom(service, 'bruno')).to.deep.equal([]);
		expect(affected.map(({ _id }) => _id)).to.deep.equal(['ana']);
	});

	it('scopes a targeted refresh of the admin axis to the given targets', async () => {
		findPresenceDisabledByAdmin.returns(fakeCursor([{ _id: 'ana' }, { _id: 'diego' }]));
		await service.refresh();

		findPresenceDisabledByAdmin.returns(fakeCursor([]));
		await service.refresh(['ana']);

		expect(await hiddenFrom(service, 'bruno')).to.deep.equal(['diego']);
		sinon.assert.calledWithExactly(findPresenceDisabledByAdmin.lastCall, ['ana'], sinon.match.defined);
	});

	it('hides everyone when presence is disabled workspace-wide', async () => {
		settingValues.Accounts_UserStatus_Enabled = false;
		findUsersNotOffline.returns(fakeCursor([{ _id: 'ana' }, { _id: 'bruno' }]));

		const affected = await service.refresh();

		expect(await hiddenFrom(service, 'bruno')).to.deep.equal('ALL');
		expect(await hiddenFrom(service, null)).to.deep.equal('ALL');
		expect(await service.isPresenceDisabledFor('carla')).to.equal(true);
		expect(affected.map(({ _id }) => _id)).to.deep.equal(['ana', 'bruno']);
	});

	it('reports everyone again on a repeated refresh while the workspace policy is on', async () => {
		settingValues.Accounts_UserStatus_Enabled = false;
		findUsersNotOffline.returns(fakeCursor([{ _id: 'ana' }]));
		await service.refresh();

		const affected = await service.refresh();

		expect(affected.map(({ _id }) => _id)).to.deep.equal(['ana']);
	});

	it('skips both per-user queries while the workspace policy is on', async () => {
		settingValues.Accounts_UserStatus_Enabled = false;
		findUsersNotOffline.returns(fakeCursor([]));
		findWithStatusVisibilityConfig.resetHistory();
		findPresenceDisabledByAdmin.resetHistory();

		await service.refresh();

		expect(findWithStatusVisibilityConfig.called).to.be.false;
		expect(findPresenceDisabledByAdmin.called).to.be.false;
	});

	it('gives everyone their real presence back when the workspace policy is turned off', async () => {
		settingValues.Accounts_UserStatus_Enabled = false;
		findUsersNotOffline.returns(fakeCursor([{ _id: 'ana' }, { _id: 'bruno' }]));
		await service.refresh();

		settingValues.Accounts_UserStatus_Enabled = true;
		const affected = await service.refresh();

		expect(await hiddenFrom(service, 'bruno')).to.deep.equal([]);
		expect(affected.map(({ _id }) => _id)).to.deep.equal(['ana', 'bruno']);
	});

	it('does not apply an unscoped invalidation locally, so the listener pass still sees the transition', async () => {
		settingValues.Accounts_UserStatus_Enabled = false;
		findUsersNotOffline.returns(fakeCursor([{ _id: 'ana' }]));
		await service.refresh();

		settingValues.Accounts_UserStatus_Enabled = true;
		await service.invalidate();
		const affected = await service.refresh();

		expect(affected.map(({ _id }) => _id)).to.deep.equal(['ana']);
	});

	it('broadcasts to every viewer when a target is invalidated with allViewers', async () => {
		await service.invalidate(['ana'], { allViewers: true });

		sinon.assert.calledWithExactly(broadcast, 'presence.invalidateVisibility', { targets: ['ana'], viewers: undefined });
	});

	describe('admin exception list', () => {
		const target = (chosen: string[]) => ({
			_id: 'target',
			settings: { preferences: { statusVisibilityDenied: chosen } },
			statusVisibilityDeniedByAdmin: ['imposed'],
		});

		beforeEach(async () => {
			findWithStatusVisibilityConfig.returns(fakeCursor([target([])]));
			await service.refresh();
		});

		it('should union the admin list with the user list', async () => {
			findWithStatusVisibilityConfig.returns(fakeCursor([target(['chosen'])]));

			await service.refresh();

			expect(await hiddenFrom(service, 'chosen')).to.deep.equal(['target']);
			expect(await hiddenFrom(service, 'imposed')).to.deep.equal(['target']);
			expect(await hiddenFrom(service, 'bystander')).to.deep.equal([]);
		});

		it('should keep the admin list when Accounts_StatusVisibility_Enabled is off', async () => {
			settingValues.Accounts_StatusVisibility_Enabled = false;
			findWithStatusVisibilityConfig.returns(fakeCursor([target(['chosen'])]));

			await service.refresh();

			expect(await hiddenFrom(service, 'imposed')).to.deep.equal(['target']);
			expect(await hiddenFrom(service, 'chosen')).to.deep.equal([]);
		});

		it('flags a target hidden only by an admin exception as restricted for the sync broadcast gate', async () => {
			await service.refresh();

			expect((await service.getRestrictedUsers()).sort()).to.deep.equal(['target']);
		});
	});

	describe('with the admin status hiding disabled, by setting or by a license that forces it off', () => {
		beforeEach(() => {
			settingValues.Accounts_StatusVisibility_Admin_Enabled = false;
		});

		it('reads no user at all, so a disabled feature costs no query', async () => {
			findWithStatusVisibilityConfig.resetHistory();
			findPresenceDisabledByAdmin.resetHistory();

			await service.refresh();

			expect(findWithStatusVisibilityConfig.called).to.be.false;
			expect(findPresenceDisabledByAdmin.called).to.be.false;
		});

		it('hides nobody, whatever rules the users and the admin had stored', async () => {
			findWithStatusVisibilityConfig.returns(fakeCursor([blocking('ana', ['bruno'])]));
			findPresenceDisabledByAdmin.returns(fakeCursor([{ _id: 'target' }]));

			await service.refresh();

			expect(await hiddenFrom(service, 'bruno')).to.deep.equal([]);
			expect(await service.isPresenceDisabledFor('target')).to.equal(false);
			expect(await service.getRestrictedUsers()).to.deep.equal([]);
		});

		it('still hides everyone when the workspace turned the user status off', async () => {
			settingValues.Accounts_UserStatus_Enabled = false;

			await service.refresh();

			expect(await hiddenFrom(service, 'bruno')).to.deep.equal('ALL');
		});

		it('reports every presence when the workspace turns the user status back on', async () => {
			settingValues.Accounts_UserStatus_Enabled = false;
			await service.refresh();

			settingValues.Accounts_UserStatus_Enabled = true;
			findUsersNotOffline.returns(fakeCursor([{ _id: 'ana' }]));

			expect(await service.refresh()).to.deep.equal([{ _id: 'ana' }]);
		});

		it('reports the users it stops hiding so their real presence is broadcast again', async () => {
			settingValues.Accounts_StatusVisibility_Admin_Enabled = true;
			findPresenceDisabledByAdmin.returns(fakeCursor([{ _id: 'target' }]));
			await service.refresh();

			settingValues.Accounts_StatusVisibility_Admin_Enabled = false;
			findPresenceUsersByIds.returns(fakeCursor([{ _id: 'target' }]));

			expect(await service.refresh()).to.deep.equal([{ _id: 'target' }]);
			sinon.assert.calledWithExactly(findPresenceUsersByIds, ['target'], sinon.match.defined);
		});
	});
});
