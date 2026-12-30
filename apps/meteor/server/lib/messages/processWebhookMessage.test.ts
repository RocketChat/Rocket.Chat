import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import type { IUser, RequiredField } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import sinon from 'sinon';

import { createFakeRoom, createFakeUser } from '../../../tests/mocks/data';

const sendMessage = sinon.stub();

let processWebhookMessage: typeof import('./processWebhookMessage').processWebhookMessage;

describe('processWebhookMessage to an ordinary room and an XMPP room while XMPP is off (configuration-and-lifecycle R16)', () => {
	const user = createFakeUser({ username: 'hook' }) as RequiredField<IUser, 'username'>;
	const ordinary = createFakeRoom({ name: 'ordinary' });
	const xmpp = createFakeRoom({
		name: 'xmpp',
		xmppFederation: { version: 1, role: 'host-muc', muc: 'xmpp@conference.rc.example', origin: 'rc.example' },
	});
	const channel = ['#ordinary', '#xmpp'];

	before(async () => {
		mock.module('../../settings', {
			exports: { settings: { get: (key: string) => (key === 'Message_MaxAllowedSize' ? 5000 : undefined) } },
		});
		mock.module('../authorization/canSendMessage', { exports: { validateRoomMessagePermissionsAsync: sinon.stub() } });
		mock.module('../logger/system', { exports: { SystemLogger: { warn: sinon.stub() } } });
		mock.module('../rooms/getRoomByNameOrIdWithOptionToJoin', {
			exports: {
				getRoomByNameOrIdWithOptionToJoin: async ({ nameOrId }: { nameOrId: string }) =>
					[ordinary, xmpp].find(({ name }) => name === nameOrId),
			},
		});
		mock.module('./sendMessage', { exports: { sendMessage, validateMessage: sinon.stub() } });
		({ processWebhookMessage } = await import('./processWebhookMessage'));
	});

	beforeEach(() => {
		sendMessage.reset();
		sendMessage.resolves({ _id: 'sent' });
	});

	after(() => mock.restoreAll());

	it('sends to neither room', async () => {
		await expect(processWebhookMessage({ channel, text: 'hello' }, user)).to.be.rejectedWith(
			ClientSafeError,
			'error-xmpp-federation-disabled',
		);

		expect(sendMessage.called).to.equal(false);
	});

	it('sends to the ordinary room and reports the other when asked for a response per room', async () => {
		const response = await processWebhookMessage({ channel, text: 'hello', separateResponse: true }, user);

		expect(response).to.deep.equal([
			{ channel: '#ordinary', message: { _id: 'sent' } },
			{ channel: '#xmpp', error: 'error-xmpp-federation-disabled' },
		]);
		expect(sendMessage.calledOnce).to.equal(true);
	});
});
