import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

const getRoom = sinon.stub();
const canManageConferenceRoom = sinon.stub();

let assertCanManageLink: typeof import('./assertCanManageLink').assertCanManageLink;

describe('assertCanManageLink', () => {
	const user = { _id: 'user1', roles: ['user'] };

	before(async () => {
		mock.module('@rocket.chat/core-services', { exports: { VideoConf: { getRoom } } });
		mock.module('./canManageConferenceRoom', { exports: { canManageConferenceRoom } });
		({ assertCanManageLink } = await import('./assertCanManageLink'));
	});

	after(() => {
		mock.restoreAll();
	});

	beforeEach(() => {
		getRoom.reset();
		canManageConferenceRoom.reset();
		getRoom.resolves({ _id: 'link1', rid: 'room1' });
		canManageConferenceRoom.resolves(true);
	});

	it("passes for someone who may manage the links of the link's room", async () => {
		await assertCanManageLink(user, 'link1');

		expect(getRoom.calledOnceWith('link1')).to.be.true;
		expect(canManageConferenceRoom.calledOnceWith(user, 'room1')).to.be.true;
	});

	it('refuses an unknown link', async () => {
		getRoom.resolves(null);

		await expect(assertCanManageLink(user, 'link1')).to.be.rejectedWith('error-invalid-conference-room');
		expect(canManageConferenceRoom.called).to.be.false;
	});

	it('refuses someone who may not manage the links', async () => {
		canManageConferenceRoom.resolves(false);

		await expect(assertCanManageLink(user, 'link1')).to.be.rejectedWith('error-not-allowed');
	});
});
