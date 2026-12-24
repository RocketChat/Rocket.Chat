import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { createFakeRoom } from '../../../tests/mocks/data';

const beforeLeave = sinon.stub();
const findByTeamIdAndRoomsId = sinon.stub();

let getTeamRoomsToLeave: typeof import('./getTeamRoomsToLeave').getTeamRoomsToLeave;

describe('getTeamRoomsToLeave', () => {
	const channel = createFakeRoom({ t: 'c' });
	const xmppChannel = createFakeRoom({
		t: 'c',
		xmppFederation: { version: 1, role: 'host-muc', muc: 'general@conference.rc.example', origin: 'rc.example' },
	});

	before(async () => {
		mock.module('@rocket.chat/core-services', { exports: { Room: { beforeLeave } } });
		mockModel('Rooms', { findByTeamIdAndRoomsId });
		({ getTeamRoomsToLeave } = await import('./getTeamRoomsToLeave'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		beforeLeave.reset();
		beforeLeave.resolves();
		findByTeamIdAndRoomsId.reset();
	});

	it('should return only the rooms that belong to the team', async () => {
		findByTeamIdAndRoomsId.returns({ toArray: async () => [channel] });

		expect(await getTeamRoomsToLeave('team', [channel._id, 'elsewhere'])).to.deep.equal([channel._id]);
		expect(findByTeamIdAndRoomsId.calledOnceWithExactly('team', [channel._id, 'elsewhere'])).to.equal(true);
	});

	it('should refuse when any of the rooms does not let users leave (configuration-and-lifecycle R16)', async () => {
		findByTeamIdAndRoomsId.returns({ toArray: async () => [channel, xmppChannel] });
		beforeLeave.withArgs(xmppChannel).rejects(new Error('error-xmpp-federation-disabled'));

		await expect(getTeamRoomsToLeave('team', [channel._id, xmppChannel._id])).to.be.rejectedWith('error-xmpp-federation-disabled');
	});

	it('should look for no rooms when none is given', async () => {
		expect(await getTeamRoomsToLeave('team')).to.deep.equal([]);
		// The endpoints accept null too
		expect(await getTeamRoomsToLeave('team', null)).to.deep.equal([]);
		expect(findByTeamIdAndRoomsId.called).to.equal(false);
	});
});
