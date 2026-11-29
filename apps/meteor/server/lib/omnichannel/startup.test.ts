import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const registerGuest = { patch: sinon.stub() };
const mergeFieldsIntoContact = sinon.stub();
const findAllByVisitorId = sinon.stub();

type RegisterGuestPatch = (originalFn: sinon.SinonStub, newData: Record<string, unknown>, options?: unknown) => Promise<unknown>;
let registerGuestPatch: RegisterGuestPatch;

describe('registerGuest contact merge patch', () => {
	before(async () => {
		mock.module('@rocket.chat/omni-core', { exports: { registerGuest } });
		mock.module('@rocket.chat/accounts', { exports: { loginHooks: { onLogout: sinon.stub() } } });
		mock.module('./business-hour', { exports: { businessHourManager: {} } });
		mock.module('./business-hour/Helper', { exports: { createDefaultBusinessHourIfNotExists: sinon.stub() } });
		mock.module('./statistics/LivechatAgentActivityMonitor', { exports: { LivechatAgentActivityMonitor: sinon.stub() } });
		mock.module('./utils', { exports: { setUserStatusLivechatIf: sinon.stub() } });
		mock.module('./roomAccessValidator.internalService', { exports: {} });
		mock.module('./contacts/ContactMerger', { exports: { ContactMerger: { mergeFieldsIntoContact } } });
		mock.module('../../api/lib/maybeMigrateLivechatRoom', { exports: { maybeMigrateLivechatRoom: sinon.stub() } });
		mock.module('../../settings', { exports: { settings: { get: sinon.stub(), watch: sinon.stub() } } });
		mock.module('../authorization/hasPermission', { exports: { hasPermissionAsync: sinon.stub() } });
		mock.module('../callbacks', { exports: { callbacks: { add: sinon.stub(), priority: {} } } });
		mock.module('../callbacks/beforeLeaveRoomCallback', { exports: { beforeLeaveRoomCallback: { add: sinon.stub() } } });
		mock.module('../i18n', { exports: { i18n: { t: sinon.stub() } } });
		mock.module('../notifyListener', { exports: { notifyOnUserChange: sinon.stub() } });
		mock.module('../rooms/roomCoordinator', { exports: { roomCoordinator: { setRoomFind: sinon.stub() } } });

		await import('./startup');
		registerGuestPatch = registerGuest.patch.firstCall.args[0];
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('LivechatContacts', { findAllByVisitorId });
	});

	beforeEach(() => {
		mergeFieldsIntoContact.reset();
		findAllByVisitorId.reset();
	});

	const withContacts = (contacts: Record<string, unknown>[]) => findAllByVisitorId.returns({ toArray: async () => contacts });

	it('is registered once when the module loads', () => {
		expect(registerGuest.patch.calledOnce).to.be.true;
	});

	it('returns null without touching contacts when the guest was not registered', async () => {
		const originalFn = sinon.stub().resolves(null);

		const result = await registerGuestPatch(originalFn, { token: 'token', name: 'Jane' }, { shouldConsiderIdleAgent: false });

		expect(result).to.be.null;
		expect(originalFn.calledOnceWithExactly({ token: 'token', name: 'Jane' }, { shouldConsiderIdleAgent: false })).to.be.true;
		expect(findAllByVisitorId.notCalled).to.be.true;
		expect(mergeFieldsIntoContact.notCalled).to.be.true;
	});

	it('merges the registered data into every contact of the visitor and returns the visitor', async () => {
		const visitor = { _id: 'visitor1', username: 'guest-1' };
		const knownContact = { _id: 'contact1' };
		const unknownContact = { _id: 'contact2', unknown: true };
		withContacts([knownContact, unknownContact]);

		const result = await registerGuestPatch(sinon.stub().resolves(visitor), {
			token: 'token',
			name: 'Jane',
			phone: { number: '+15551234567' },
			email: ' Jane@Example.com ',
			username: 'jane',
		});

		expect(result).to.equal(visitor);
		expect(findAllByVisitorId.calledOnceWithExactly('visitor1')).to.be.true;
		const fields = [
			{ type: 'name', value: 'Jane' },
			{ type: 'phone', value: '+15551234567' },
			{ type: 'email', value: 'jane@example.com' },
			{ type: 'username', value: 'jane' },
		];
		expect(mergeFieldsIntoContact.callCount).to.equal(2);
		expect(mergeFieldsIntoContact.firstCall.args[0]).to.deep.equal({ fields, contact: knownContact, conflictHandlingMode: 'conflict' });
		expect(mergeFieldsIntoContact.secondCall.args[0]).to.deep.equal({ fields, contact: unknownContact, conflictHandlingMode: 'overwrite' });
	});

	it("falls back to the visitor's username and leaves out an invalid email and missing fields", async () => {
		withContacts([{ _id: 'contact1' }]);

		await registerGuestPatch(sinon.stub().resolves({ _id: 'visitor1', username: 'guest-1' }), { token: 'token', email: 'not-an-email' });

		expect(mergeFieldsIntoContact.calledOnce).to.be.true;
		expect(mergeFieldsIntoContact.firstCall.args[0].fields).to.deep.equal([{ type: 'username', value: 'guest-1' }]);
	});

	it('returns the visitor without merging when the visitor has no contacts', async () => {
		const visitor = { _id: 'visitor1', username: 'guest-1' };
		withContacts([]);

		const result = await registerGuestPatch(sinon.stub().resolves(visitor), { token: 'token', name: 'Jane' });

		expect(result).to.equal(visitor);
		expect(mergeFieldsIntoContact.notCalled).to.be.true;
	});
});
