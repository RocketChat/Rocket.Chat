import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { IMessage } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import sinon from 'sinon';

import { createFakeMessage, createFakeRoom, createFakeUser } from '../../../tests/mocks/data';

const settingsGet = sinon.stub();

let MessageService: typeof import('./service').MessageService;

describe('MessageService in XMPP rooms (configuration-and-lifecycle R16)', () => {
	const xmppRoom = createFakeRoom({
		xmppFederation: { version: 1, role: 'host-muc', muc: 'general@conference.rc.example', origin: 'rc.example' },
	});
	const message = createFakeMessage() as IMessage;
	const refusal = 'error-xmpp-federation-disabled';

	before(async () => {
		mock.module('@rocket.chat/apps', { exports: { AppEvents: {}, Apps: {} } });
		mock.module('../../../ee/server/hooks/messages/BeforeSaveCannedResponse', { exports: { BeforeSaveCannedResponse: class {} } });
		mock.module('../../hooks/messages/notifyUsersOnMessage', { exports: { notifyUsersOnSystemMessage: sinon.stub() } });
		mock.module('../../lib/logger/system', { exports: { SystemLogger: {} } });
		mock.module('../../lib/messages/deleteMessage', { exports: { deleteMessage: sinon.stub() } });
		mock.module('../../lib/messages/parseUrlsInMessage', { exports: { parseUrlsInMessage: sinon.stub() } });
		mock.module('../../lib/messages/sendMessage', { exports: { sendMessage: sinon.stub() } });
		mock.module('../../lib/messages/updateMessage', { exports: { updateMessage: sinon.stub() } });
		mock.module('../../lib/messaging/discussions/updateAndNotifyParentRoomWithParentMessage', {
			exports: { incrementAndNotifyParentRoomWithParentMessage: sinon.stub() },
		});
		mock.module('../../lib/messaging/reactions/setReaction', { exports: { executeSetReaction: sinon.stub() } });
		mock.module('../../lib/notifyListener', { exports: { notifyOnRoomChangedById: sinon.stub(), notifyOnMessageChange: sinon.stub() } });
		mock.module('../../lib/utils/getUserAvatarURL', { exports: { getUserAvatarURL: sinon.stub() } });
		mock.module('../../meteor-methods/messages/sendMessage', { exports: { executeSendMessage: sinon.stub() } });
		mock.module('../../settings', { exports: { settings: { get: settingsGet } } });
		mock.module('./hooks/AfterSaveOEmbed', { exports: { OEmbed: {} } });
		mock.module('./hooks/BeforeSaveBadWords', { exports: { BeforeSaveBadWords: class {} } });
		mock.module('./hooks/BeforeSaveCheckMAC', { exports: { BeforeSaveCheckMAC: class {} } });
		mock.module('./hooks/BeforeSaveJumpToMessage', { exports: { BeforeSaveJumpToMessage: class {} } });
		mock.module('./hooks/BeforeSaveMarkdownParser', { exports: { BeforeSaveMarkdownParser: class {} } });
		mock.module('./hooks/BeforeSaveMentions', { exports: { mentionServer: {} } });
		mock.module('./hooks/BeforeSavePreventMention', { exports: { BeforeSavePreventMention: class {} } });
		mock.module('./hooks/BeforeSaveSpotify', { exports: { BeforeSaveSpotify: class {} } });
		({ MessageService } = await import('./service'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		settingsGet.reset();
		settingsGet.withArgs('XMPP_Server_Enabled').returns(false);
		settingsGet.withArgs('XMPP_Server_Domain').returns('rc.example');
	});

	it('refuses to save a message of a local user while XMPP is off', async () => {
		await expect(new MessageService().beforeSave({ message, room: xmppRoom, user: createFakeUser() })).to.be.rejectedWith(refusal);
	});

	it('refuses a reaction while XMPP is off', async () => {
		await expect(new MessageService().beforeReacted(message, xmppRoom)).to.be.rejectedWith(refusal);
	});

	it('refuses to delete a message while XMPP is off', async () => {
		await expect(new MessageService().beforeDelete(message, xmppRoom)).to.be.rejectedWith(refusal);
	});

	it('allows reacting and deleting while XMPP is on', async () => {
		settingsGet.withArgs('XMPP_Server_Enabled').returns(true);

		await new MessageService().beforeReacted(message, xmppRoom);
		await new MessageService().beforeDelete(message, xmppRoom);
	});
});
