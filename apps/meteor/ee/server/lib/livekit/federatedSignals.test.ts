import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { IUser } from '@rocket.chat/core-typings';
import { VideoConferenceStatus } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const findOneById = sinon.stub();
const canAccessConference = sinon.stub();
const sendRTCHand = sinon.stub();
const sendRTCReaction = sinon.stub();
const countByRoomIdAndUserId = sinon.stub();

let sendFederatedHand: typeof import('./federatedSignals').sendFederatedHand;
let sendFederatedReaction: typeof import('./federatedSignals').sendFederatedReaction;

const user = { _id: 'uid', username: 'alice' } as IUser;
const federatedCall = {
	_id: 'call',
	rid: 'rid',
	providerName: 'livekit',
	status: 1,
	federation: { mrid: '!room:rc1', slotId: 'm.call#ROOM' },
};

describe('federated hands and reactions', () => {
	before(async () => {
		mock.module('@rocket.chat/core-services', {
			exports: { Authorization: { canAccessConference }, FederationMatrix: { sendRTCHand, sendRTCReaction } },
		});
		mock.module('@rocket.chat/logger', {
			exports: {
				Logger: class {
					error = sinon.stub();
				},
			},
		});
		({ sendFederatedHand, sendFederatedReaction } = await import('./federatedSignals'));
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('VideoConference', { findOneById });
		mockModel('Subscriptions', { countByRoomIdAndUserId });
	});

	beforeEach(() => {
		[findOneById, canAccessConference, sendRTCHand, sendRTCReaction, countByRoomIdAndUserId].forEach((stub) => stub.reset());
		countByRoomIdAndUserId.resolves(1);
		findOneById.resolves(federatedCall);
		canAccessConference.resolves(true);
		sendRTCHand.resolves();
		sendRTCReaction.resolves();
	});

	it('sends no hand and no reaction for someone not joined to the room', async () => {
		countByRoomIdAndUserId.resolves(0);

		expect(await sendFederatedHand('call', user, true)).to.deep.equal({ error: 'error-videoconf-federation-non-member' });
		expect(await sendFederatedReaction('call', user, '👍')).to.deep.equal({ error: 'error-videoconf-federation-non-member' });
		expect(sendRTCHand.called).to.be.false;
		expect(sendRTCReaction.called).to.be.false;
	});

	it('raises and lowers the member hand for the other homeservers', async () => {
		expect(await sendFederatedHand('call', user, true)).to.deep.equal({ sent: true });
		expect(await sendFederatedHand('call', user, false)).to.deep.equal({ sent: true });

		expect(sendRTCHand.firstCall.args).to.deep.equal([federatedCall, user, true]);
		expect(sendRTCHand.secondCall.args).to.deep.equal([federatedCall, user, false]);
	});

	it('shows the other homeservers a reaction of the member', async () => {
		expect(await sendFederatedReaction('call', user, '🎉')).to.deep.equal({ sent: true });
		expect(sendRTCReaction.firstCall.args).to.deep.equal([federatedCall, user, '🎉']);
	});

	it('refuses a call that has ended, telling nobody', async () => {
		findOneById.resolves({ ...federatedCall, endedAt: new Date() });

		expect(await sendFederatedHand('call', user, true)).to.deep.equal({ error: 'error-videoconf-invalid-call' });
		expect(sendRTCHand.called).to.be.false;
	});

	it('refuses a call whose status says it is over, even without an end date, telling nobody', async () => {
		for (const status of [VideoConferenceStatus.EXPIRED, VideoConferenceStatus.ENDED, VideoConferenceStatus.DECLINED]) {
			findOneById.resolves({ ...federatedCall, status });

			expect(await sendFederatedHand('call', user, true)).to.deep.equal({ error: 'error-videoconf-invalid-call' });
		}
		expect(sendRTCHand.called).to.be.false;
	});

	it('refuses someone who cannot access the conference, telling nobody', async () => {
		canAccessConference.resolves(false);

		expect(await sendFederatedReaction('call', user, '🎉')).to.deep.equal({ error: 'forbidden' });
		expect(sendRTCReaction.called).to.be.false;
	});

	// Outside a federated call everyone in it hears about hands and reactions over the call itself.
	it('refuses a call that is not federated', async () => {
		findOneById.resolves({ ...federatedCall, federation: undefined });

		expect(await sendFederatedHand('call', user, true)).to.deep.equal({ error: 'error-videoconf-not-federated' });
		expect(sendRTCHand.called).to.be.false;
	});

	it('reports a hand the other homeservers could not be told about', async () => {
		sendRTCHand.rejects(new Error('no membership'));

		expect(await sendFederatedHand('call', user, true)).to.deep.equal({ error: 'error-videoconf-federated-signal-failed' });
	});
});
