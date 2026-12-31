import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const notifyOnSettingChangedById = sinon.stub<[string], Promise<void>>();
const systemLoggerError = sinon.stub();
const settingsGet = sinon.stub<[string], boolean | undefined>();

const SettingsMock = {
	findOneById: sinon.stub<[string, Record<string, unknown>], Promise<{ value: boolean; blocked?: boolean } | null>>(),
	updateValueById: sinon.stub<[string, boolean], Promise<{ modifiedCount: number }>>(),
};

const ServerEventsMock = {
	createAuditServerEvent: sinon.stub(),
};

const actor = {
	_id: 'manager-1',
	username: 'manager',
	ip: '127.0.0.1',
	useragent: 'test-agent',
};

let LIVECHAT_ENABLE_BUSINESS_HOURS_SETTING: typeof import('./businessHours').LIVECHAT_ENABLE_BUSINESS_HOURS_SETTING;
let setLivechatBusinessHoursEnabled: typeof import('./businessHours').setLivechatBusinessHoursEnabled;

describe('setLivechatBusinessHoursEnabled', () => {
	before(async () => {
		mock.module('../../../../lib/logger/system', {
			exports: {
				SystemLogger: { error: systemLoggerError },
			},
		});
		mock.module('../../../../lib/notifyListener', {
			exports: {
				notifyOnSettingChangedById,
			},
		});
		mock.module('../../../../lib/omnichannel/business-hour', {
			exports: {
				businessHourManager: { getBusinessHour: sinon.stub() },
			},
		});
		mock.module('../../../../settings', {
			exports: {
				settings: { get: settingsGet },
			},
		});
		({ LIVECHAT_ENABLE_BUSINESS_HOURS_SETTING, setLivechatBusinessHoursEnabled } = await import('./businessHours'));
		mockModel('Settings', SettingsMock);
		mockModel('ServerEvents', ServerEventsMock);
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		notifyOnSettingChangedById.reset();
		notifyOnSettingChangedById.resolves();
		systemLoggerError.resetHistory();
		settingsGet.reset();
		ServerEventsMock.createAuditServerEvent.reset();
		ServerEventsMock.createAuditServerEvent.resolves();
		SettingsMock.findOneById.reset();
		SettingsMock.updateValueById.reset();
		SettingsMock.updateValueById.resolves({ modifiedCount: 1 });
	});

	it('returns not-found without updating or auditing when the setting does not exist', async () => {
		SettingsMock.findOneById.resolves(null);

		const result = await setLivechatBusinessHoursEnabled(true, actor);

		expect(result).to.equal('not-found');
		expect(SettingsMock.updateValueById.called).to.be.false;
		expect(ServerEventsMock.createAuditServerEvent.called).to.be.false;
		expect(notifyOnSettingChangedById.called).to.be.false;
	});

	it('returns unchanged without updating or notifying when DB and cache already match', async () => {
		SettingsMock.findOneById.resolves({ value: true });
		settingsGet.returns(true);

		const result = await setLivechatBusinessHoursEnabled(true, actor);

		expect(result).to.equal('unchanged');
		expect(SettingsMock.updateValueById.called).to.be.false;
		expect(ServerEventsMock.createAuditServerEvent.called).to.be.false;
		expect(notifyOnSettingChangedById.called).to.be.false;
	});

	it('re-notifies without auditing when DB already matches but cached value is stale', async () => {
		SettingsMock.findOneById.resolves({ value: true });
		settingsGet.returns(false);

		const result = await setLivechatBusinessHoursEnabled(true, actor);

		expect(result).to.equal('unchanged');
		expect(SettingsMock.updateValueById.called).to.be.false;
		expect(ServerEventsMock.createAuditServerEvent.called).to.be.false;
		sinon.assert.calledOnceWithExactly(notifyOnSettingChangedById, LIVECHAT_ENABLE_BUSINESS_HOURS_SETTING);
	});

	it('returns blocked without updating or auditing when the setting is blocked', async () => {
		SettingsMock.findOneById.resolves({ value: false, blocked: true });

		const result = await setLivechatBusinessHoursEnabled(true, actor);

		expect(result).to.equal('blocked');
		expect(SettingsMock.updateValueById.called).to.be.false;
		expect(ServerEventsMock.createAuditServerEvent.called).to.be.false;
		expect(notifyOnSettingChangedById.called).to.be.false;
	});

	it('returns blocked even when the blocked setting already matches the target value', async () => {
		SettingsMock.findOneById.resolves({ value: true, blocked: true });

		const result = await setLivechatBusinessHoursEnabled(true, actor);

		expect(result).to.equal('blocked');
		expect(SettingsMock.updateValueById.called).to.be.false;
		expect(ServerEventsMock.createAuditServerEvent.called).to.be.false;
		expect(notifyOnSettingChangedById.called).to.be.false;
	});

	it('enables business hours, emits an audit event, and awaits listener notification', async () => {
		SettingsMock.findOneById.resolves({ value: false });

		const result = await setLivechatBusinessHoursEnabled(true, actor);

		expect(result).to.equal('updated');
		sinon.assert.calledOnceWithExactly(SettingsMock.updateValueById, LIVECHAT_ENABLE_BUSINESS_HOURS_SETTING, true);
		sinon.assert.calledOnceWithExactly(
			ServerEventsMock.createAuditServerEvent,
			'settings.changed',
			{ id: LIVECHAT_ENABLE_BUSINESS_HOURS_SETTING, previous: false, current: true },
			{ type: 'user', ...actor },
		);
		sinon.assert.calledOnceWithExactly(notifyOnSettingChangedById, LIVECHAT_ENABLE_BUSINESS_HOURS_SETTING);
	});

	it('disables business hours, emits an audit event, and awaits listener notification', async () => {
		SettingsMock.findOneById.resolves({ value: true });

		const result = await setLivechatBusinessHoursEnabled(false, actor);

		expect(result).to.equal('updated');
		sinon.assert.calledOnceWithExactly(SettingsMock.updateValueById, LIVECHAT_ENABLE_BUSINESS_HOURS_SETTING, false);
		sinon.assert.calledOnceWithExactly(
			ServerEventsMock.createAuditServerEvent,
			'settings.changed',
			{ id: LIVECHAT_ENABLE_BUSINESS_HOURS_SETTING, previous: true, current: false },
			{ type: 'user', ...actor },
		);
		sinon.assert.calledOnceWithExactly(notifyOnSettingChangedById, LIVECHAT_ENABLE_BUSINESS_HOURS_SETTING);
	});

	it('logs audit insertion failures without skipping notification or rejecting the update', async () => {
		SettingsMock.findOneById.resolves({ value: false });
		ServerEventsMock.createAuditServerEvent.rejects(new Error('audit down'));

		const result = await setLivechatBusinessHoursEnabled(true, actor);
		await new Promise<void>((resolve) => setImmediate(resolve));

		expect(result).to.equal('updated');
		sinon.assert.calledOnceWithExactly(notifyOnSettingChangedById, LIVECHAT_ENABLE_BUSINESS_HOURS_SETTING);
		sinon.assert.calledOnce(systemLoggerError);
	});

	it('returns blocked without auditing when the database update modifies no documents and the value remains unchanged', async () => {
		SettingsMock.findOneById.resolves({ value: false });
		SettingsMock.updateValueById.resolves({ modifiedCount: 0 });

		const result = await setLivechatBusinessHoursEnabled(true, actor);

		expect(result).to.equal('blocked');
		expect(ServerEventsMock.createAuditServerEvent.called).to.be.false;
		expect(notifyOnSettingChangedById.called).to.be.false;
	});

	it('re-notifies and returns unchanged without auditing when a concurrent update already applied the value', async () => {
		SettingsMock.findOneById.onFirstCall().resolves({ value: false });
		SettingsMock.findOneById.onSecondCall().resolves({ value: true });
		SettingsMock.updateValueById.resolves({ modifiedCount: 0 });

		const result = await setLivechatBusinessHoursEnabled(true, actor);

		expect(result).to.equal('unchanged');
		expect(ServerEventsMock.createAuditServerEvent.called).to.be.false;
		sinon.assert.calledOnceWithExactly(notifyOnSettingChangedById, LIVECHAT_ENABLE_BUSINESS_HOURS_SETTING);
	});

	it('returns not-found without auditing when the setting disappears during update', async () => {
		SettingsMock.findOneById.onFirstCall().resolves({ value: false });
		SettingsMock.findOneById.onSecondCall().resolves(null);
		SettingsMock.updateValueById.resolves({ modifiedCount: 0 });

		const result = await setLivechatBusinessHoursEnabled(true, actor);

		expect(result).to.equal('not-found');
		expect(ServerEventsMock.createAuditServerEvent.called).to.be.false;
		expect(notifyOnSettingChangedById.called).to.be.false;
	});

	it('propagates notification errors so the caller does not report success before notification runs', async () => {
		SettingsMock.findOneById.resolves({ value: false });
		notifyOnSettingChangedById.rejects(new Error('notify failed'));

		let caught: unknown;
		try {
			await setLivechatBusinessHoursEnabled(true, actor);
		} catch (error) {
			caught = error;
		}

		expect(caught).to.be.instanceOf(Error);
	});
});
