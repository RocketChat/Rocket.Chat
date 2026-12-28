import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

const updater = {
	set: sinon.stub(),
	addToSet: sinon.stub(),
};

const UsersMock = {
	getUpdater: sinon.stub().returns(updater),
	updateFromUpdater: sinon.stub().resolves(),
};

const SubscriptionsMock = {
	updateCustomFieldsDirectMessagesByUserId: sinon.stub().resolves({ modifiedCount: 1 }),
};

const notifyOnSubscriptionChangedByUserIdAndRoomType = sinon.stub();
const settingsGet = sinon.stub();

let saveCustomFieldsWithoutValidation: typeof import('./saveCustomFieldsWithoutValidation').saveCustomFieldsWithoutValidation;

describe('saveCustomFieldsWithoutValidation', () => {
	before(async () => {
		mock.module('@rocket.chat/models', {
			exports: {
				Users: UsersMock,
				Subscriptions: SubscriptionsMock,
				onceTransactionCommitedSuccessfully: async (fn: () => Promise<void>) => fn(),
			},
		});
		mock.module('../../settings', {
			exports: {
				settings: { get: settingsGet },
			},
		});
		mock.module('../notifyListener', {
			exports: {
				notifyOnSubscriptionChangedByUserIdAndRoomType,
			},
		});
		({ saveCustomFieldsWithoutValidation } = await import('./saveCustomFieldsWithoutValidation'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		updater.set.resetHistory();
		updater.addToSet.resetHistory();
		UsersMock.getUpdater.resetHistory();
		UsersMock.updateFromUpdater.resetHistory();
		SubscriptionsMock.updateCustomFieldsDirectMessagesByUserId.resetHistory();
		SubscriptionsMock.updateCustomFieldsDirectMessagesByUserId.resolves({ modifiedCount: 1 });
		notifyOnSubscriptionChangedByUserIdAndRoomType.resetHistory();
		settingsGet.reset();
	});

	it('skips array addToSet while keeping scalar set for blank optional select values not listed in options', async () => {
		settingsGet.returns(
			JSON.stringify({
				role: {
					type: 'select',
					options: ['student', 'teacher'],
					required: false,
					modifyRecordField: { array: true, field: 'roles' },
				},
				department: {
					type: 'select',
					options: ['eng', 'ops'],
					required: false,
					modifyRecordField: { array: false, field: 'dept' },
				},
			}),
		);

		for (const blankValue of ['', '   ', null, undefined]) {
			updater.addToSet.resetHistory();
			updater.set.resetHistory();
			await saveCustomFieldsWithoutValidation('u1', { role: blankValue, department: blankValue });
			expect(updater.addToSet.called).to.be.false;
			sinon.assert.calledWithExactly(updater.set, 'customFields.role', blankValue);
			sinon.assert.calledWithExactly(updater.set, 'customFields.department', blankValue);
			sinon.assert.calledWithExactly(updater.set, 'dept', blankValue);
		}
	});

	it('treats non-array select options as not containing blank values', async () => {
		settingsGet.returns(
			JSON.stringify({
				role: {
					type: 'select',
					options: 'student',
					required: false,
					modifyRecordField: { array: true, field: 'roles' },
				},
				team: {
					type: 'select',
					options: {},
					required: false,
					modifyRecordField: { array: true, field: 'teams' },
				},
			}),
		);

		await saveCustomFieldsWithoutValidation('u1', { role: '', team: '' });

		expect(updater.addToSet.called).to.be.false;
		sinon.assert.calledWithExactly(updater.set, 'customFields.role', '');
		sinon.assert.calledWithExactly(updater.set, 'customFields.team', '');
	});

	it('applies modifyRecordField for valid select options including explicitly configured blank options', async () => {
		settingsGet.returns(
			JSON.stringify({
				role: {
					type: 'select',
					options: ['student', ''],
					required: false,
					modifyRecordField: { array: true, field: 'roles' },
				},
				department: {
					type: 'select',
					options: ['eng'],
					required: false,
					modifyRecordField: { array: false, field: 'dept' },
				},
			}),
		);

		await saveCustomFieldsWithoutValidation('u1', { role: '', department: 'eng' });

		sinon.assert.calledOnceWithExactly(updater.addToSet, 'roles', '');
		sinon.assert.calledWithExactly(updater.set, 'dept', 'eng');
	});

	it('updates only submitted customFields keys on DM subscriptions', async () => {
		settingsGet.returns(
			JSON.stringify({
				role: { type: 'select', options: ['student', 'teacher'], required: false },
				twitter: { type: 'text', required: false },
			}),
		);

		await saveCustomFieldsWithoutValidation('u1', { twitter: '@new' });

		sinon.assert.calledOnceWithExactly(SubscriptionsMock.updateCustomFieldsDirectMessagesByUserId, 'u1', {
			twitter: '@new',
		});
		sinon.assert.calledOnceWithExactly(notifyOnSubscriptionChangedByUserIdAndRoomType, 'u1', 'd');
	});

	it('preserves both keys when two saves for different custom fields overlap', async () => {
		settingsGet.returns(
			JSON.stringify({
				role: { type: 'select', options: ['student', 'teacher'], required: false },
				twitter: { type: 'text', required: false },
			}),
		);
		const subscription = { customFields: { existing: 'keep' } as Record<string, any> };
		SubscriptionsMock.updateCustomFieldsDirectMessagesByUserId.callsFake(async (_userId: string, fields: Record<string, any>) => {
			for (const [key, value] of Object.entries(fields)) {
				subscription.customFields[key] = value;
			}
			return { modifiedCount: 1 };
		});

		await Promise.all([
			saveCustomFieldsWithoutValidation('u1', { twitter: '@new' }),
			saveCustomFieldsWithoutValidation('u1', { role: 'teacher' }),
		]);

		expect(subscription.customFields).to.deep.equal({
			existing: 'keep',
			twitter: '@new',
			role: 'teacher',
		});
		sinon.assert.calledTwice(SubscriptionsMock.updateCustomFieldsDirectMessagesByUserId);
		sinon.assert.calledWithExactly(SubscriptionsMock.updateCustomFieldsDirectMessagesByUserId, 'u1', { twitter: '@new' });
		sinon.assert.calledWithExactly(SubscriptionsMock.updateCustomFieldsDirectMessagesByUserId, 'u1', { role: 'teacher' });
	});
});
