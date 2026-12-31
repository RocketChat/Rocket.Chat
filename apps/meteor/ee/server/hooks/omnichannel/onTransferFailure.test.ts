import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const callbacks = { add: sinon.stub(), priority: { HIGH: 1 } };
const forwardRoomToDepartment = sinon.stub();
const settingsGet = sinon.stub();
const findOneEnabledAndNotArchivedById = sinon.stub();

type OnTransferFailure = (room: Record<string, unknown>, params: Record<string, unknown>) => Promise<boolean>;
let onTransferFailure: OnTransferFailure;

describe('livechat:onTransferFailure', () => {
	before(async () => {
		mock.module('../../../../server/lib/callbacks', { exports: { callbacks } });
		mock.module('../../../../server/lib/omnichannel/Helper', { exports: { forwardRoomToDepartment } });
		mock.module('../../../../server/settings', { exports: { settings: { get: settingsGet } } });
		mock.module('../../lib/omnichannel/logger', { exports: { cbLogger: { debug: sinon.stub(), info: sinon.stub() } } });

		await import('./onTransferFailure');
		onTransferFailure = callbacks.add.firstCall.args[1];
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('LivechatDepartment', { findOneEnabledAndNotArchivedById });
	});

	beforeEach(() => {
		findOneEnabledAndNotArchivedById.reset();
		forwardRoomToDepartment.reset();
		settingsGet.reset();
		settingsGet.withArgs('Omnichannel_max_fallback_forward_depth').returns(3);
	});

	const room = { _id: 'room1', t: 'l' };
	const guest = { _id: 'visitor1' };
	const department = { _id: 'sales', name: 'Sales', fallbackForwardDepartment: 'support' };

	it('is registered on livechat:onTransferFailure', () => {
		expect(callbacks.add.firstCall.args[0]).to.equal('livechat:onTransferFailure');
	});

	it('forwards the chat to the fallback department when it is enabled and not archived', async () => {
		const fallbackDepartment = { _id: 'support', name: 'Support' };
		findOneEnabledAndNotArchivedById.resolves(fallbackDepartment);
		forwardRoomToDepartment.resolves(true);

		const result = await onTransferFailure(room, { guest, transferData: { hops: 1 }, department });

		expect(result).to.be.true;
		expect(findOneEnabledAndNotArchivedById.calledOnceWithExactly('support', { projection: { name: 1, _id: 1 } })).to.be.true;
		expect(forwardRoomToDepartment.calledOnce).to.be.true;
		expect(forwardRoomToDepartment.firstCall.args[2]).to.deep.include({
			usingFallbackDep: true,
			prevDepartment: 'Sales',
			departmentId: 'support',
			department: fallbackDepartment,
			hops: 2,
		});
	});

	it('does not forward the chat when the fallback department is disabled or archived', async () => {
		findOneEnabledAndNotArchivedById.resolves(null);

		const result = await onTransferFailure(room, { guest, transferData: {}, department });

		expect(result).to.be.false;
		expect(forwardRoomToDepartment.notCalled).to.be.true;
	});

	it('does nothing when the department has no fallback department', async () => {
		const result = await onTransferFailure(room, { guest, transferData: {}, department: { _id: 'sales', name: 'Sales' } });

		expect(result).to.be.false;
		expect(findOneEnabledAndNotArchivedById.notCalled).to.be.true;
		expect(forwardRoomToDepartment.notCalled).to.be.true;
	});

	it('does nothing for a room that is not an omnichannel room', async () => {
		const result = await onTransferFailure({ _id: 'room1', t: 'c' }, { guest, transferData: {}, department });

		expect(result).to.be.false;
		expect(findOneEnabledAndNotArchivedById.notCalled).to.be.true;
	});

	it('stops forwarding once the maximum fallback depth is reached', async () => {
		findOneEnabledAndNotArchivedById.resolves({ _id: 'support', name: 'Support' });

		const result = await onTransferFailure(room, { guest, transferData: { hops: 4 }, department });

		expect(result).to.be.false;
		expect(forwardRoomToDepartment.notCalled).to.be.true;
	});
});
