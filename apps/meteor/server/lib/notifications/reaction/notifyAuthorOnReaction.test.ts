import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { IMessage, IRoom, IUser } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const message = {
	_id: 'msg1',
	rid: 'room1',
	msg: 'hello',
	u: { _id: 'author', username: 'author', name: 'Author' },
} as unknown as IMessage;

const room = { _id: 'room1', t: 'c' } as IRoom;
const reactor = { _id: 'reactor', username: 'reactor', name: 'Reactor' } as IUser;

const modelsMock = {
	Users: { findOneActiveById: sinon.stub() },
	Subscriptions: { findOneByRoomIdAndUserId: sinon.stub() },
};
const notifyDesktopUserStub = sinon.stub();
const shouldNotifyDesktopStub = sinon.stub();
const shortnameToUnicodeStub = sinon.stub();
const settingsGetStub = sinon.stub();
const i18nTStub = sinon.stub();
const parseMessageTextPerUserStub = sinon.stub();

let notifyAuthorOnReaction: typeof import('./notifyAuthorOnReaction').notifyAuthorOnReaction;

describe('notifyAuthorOnReaction', () => {
	before(async () => {
		mock.module('../../../../lib/emoji-native/shortnameToUnicode', { exports: { shortnameToUnicode: shortnameToUnicodeStub } });
		mock.module('../../i18n', { exports: { i18n: { t: i18nTStub } } });
		mock.module('../message', { exports: { parseMessageTextPerUser: parseMessageTextPerUserStub } });
		mock.module('../message/desktop', {
			exports: { notifyDesktopUser: notifyDesktopUserStub, shouldNotifyDesktop: shouldNotifyDesktopStub },
		});
		mock.module('../../../settings', { exports: { settings: { get: settingsGetStub } } });
		({ notifyAuthorOnReaction } = await import('./notifyAuthorOnReaction'));
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('Users', modelsMock.Users);
		mockModel('Subscriptions', modelsMock.Subscriptions);
	});

	beforeEach(() => {
		notifyDesktopUserStub.reset();
		notifyDesktopUserStub.resolves();
		shouldNotifyDesktopStub.reset();
		shouldNotifyDesktopStub.returns(true);
		shortnameToUnicodeStub.reset();
		shortnameToUnicodeStub.returnsArg(0);
		parseMessageTextPerUserStub.reset();
		parseMessageTextPerUserStub.callsFake(async (text: string) => text);
		i18nTStub.reset();
		i18nTStub.callsFake((key: string) => (key === 'Reaction_Notification' ? 'reacted' : key));
		settingsGetStub.reset();
		settingsGetStub.returns(true);
		settingsGetStub.withArgs('Troubleshoot_Disable_Notifications').returns(false);
		modelsMock.Users.findOneActiveById.reset();
		modelsMock.Users.findOneActiveById.resolves({ _id: 'author', status: 'online', statusConnection: 'online' });
		modelsMock.Subscriptions.findOneByRoomIdAndUserId.reset();
		modelsMock.Subscriptions.findOneByRoomIdAndUserId.resolves({ desktopNotifications: 'all', disableNotifications: false });
	});

	it('does not notify when notifications are disabled for troubleshooting', async () => {
		settingsGetStub.withArgs('Troubleshoot_Disable_Notifications').returns(true);
		await notifyAuthorOnReaction(message, { user: reactor, reaction: ':smile:', room });
		expect(notifyDesktopUserStub.called).to.be.false;
	});

	it('does not notify when user reacts to their own message', async () => {
		await notifyAuthorOnReaction(message, { user: { _id: 'author' } as IUser, reaction: ':smile:', room });
		expect(notifyDesktopUserStub.called).to.be.false;
	});

	it('does not notify when the author is not an active user', async () => {
		modelsMock.Users.findOneActiveById.resolves(null);
		await notifyAuthorOnReaction(message, { user: reactor, reaction: ':smile:', room });
		expect(modelsMock.Users.findOneActiveById.calledWith('author')).to.be.true;
		expect(notifyDesktopUserStub.called).to.be.false;
	});

	it('does not notify when the author opted out via preference', async () => {
		modelsMock.Users.findOneActiveById.resolves({
			_id: 'author',
			status: 'online',
			statusConnection: 'online',
			settings: { preferences: { receiveReactionNotifications: false } },
		});
		await notifyAuthorOnReaction(message, { user: reactor, reaction: ':smile:', room });
		expect(notifyDesktopUserStub.called).to.be.false;
	});

	it('does not notify when the author has no preference and the workspace default is off', async () => {
		settingsGetStub.withArgs('Accounts_Default_User_Preferences_receiveReactionNotifications').returns(false);
		await notifyAuthorOnReaction(message, { user: reactor, reaction: ':smile:', room });
		expect(notifyDesktopUserStub.called).to.be.false;
	});

	it('does not notify when author has no subscription', async () => {
		modelsMock.Subscriptions.findOneByRoomIdAndUserId.resolves(null);
		await notifyAuthorOnReaction(message, { user: reactor, reaction: ':smile:', room });
		expect(notifyDesktopUserStub.called).to.be.false;
	});

	it('does not notify when the author disabled notifications for the room', async () => {
		modelsMock.Subscriptions.findOneByRoomIdAndUserId.resolves({ desktopNotifications: 'all', disableNotifications: true });
		await notifyAuthorOnReaction(message, { user: reactor, reaction: ':smile:', room });
		expect(notifyDesktopUserStub.called).to.be.false;
	});

	it('does not notify when the author ignores the reactor in the room', async () => {
		modelsMock.Subscriptions.findOneByRoomIdAndUserId.resolves({
			desktopNotifications: 'all',
			disableNotifications: false,
			ignored: ['reactor'],
		});
		await notifyAuthorOnReaction(message, { user: reactor, reaction: ':smile:', room });
		expect(notifyDesktopUserStub.called).to.be.false;
	});

	it('notifies when the author ignores someone other than the reactor', async () => {
		modelsMock.Subscriptions.findOneByRoomIdAndUserId.resolves({
			desktopNotifications: 'all',
			disableNotifications: false,
			ignored: ['someone-else'],
		});
		await notifyAuthorOnReaction(message, { user: reactor, reaction: ':smile:', room });
		expect(notifyDesktopUserStub.calledOnce).to.be.true;
	});

	it('does not notify when desktop notifications are gated off', async () => {
		shouldNotifyDesktopStub.returns(false);
		await notifyAuthorOnReaction(message, { user: reactor, reaction: ':smile:', room });
		expect(notifyDesktopUserStub.called).to.be.false;
	});

	it('notifies the author with a resolved unicode body when another user reacts', async () => {
		await notifyAuthorOnReaction(message, { user: reactor, reaction: ':smile:', room });
		expect(notifyDesktopUserStub.calledOnce).to.be.true;
		expect(shortnameToUnicodeStub.calledWith(':smile:')).to.be.true;
		expect(notifyDesktopUserStub.firstCall.firstArg).to.include({
			userId: 'author',
			notificationMessage: 'reacted',
			notificationMessageNamesSender: true,
		});
	});

	it('notifies about an encrypted message without its encrypted content', async () => {
		const encryptedMessage = {
			...message,
			t: 'e2e',
			msg: '',
			content: { algorithm: 'rc.v1.aes-sha2', ciphertext: 'secret' },
		} as unknown as IMessage;

		await notifyAuthorOnReaction(encryptedMessage, { user: reactor, reaction: ':smile:', room });

		expect(i18nTStub.calledWith('Reaction_Notification', sinon.match({ message: 'Encrypted_message' }))).to.be.true;
		const { message: notifiedMessage } = notifyDesktopUserStub.firstCall.firstArg;
		expect(notifiedMessage).to.not.have.any.keys('t', 'content');
		expect(notifiedMessage).to.include({ _id: 'msg1', rid: 'room1' });
	});

	it('describes the message the way message notifications do', async () => {
		parseMessageTextPerUserStub.resolves('User_uploaded_image');
		const imageMessage = { ...message, msg: '', attachments: [{ image_url: '/file-upload/x.png', image_type: 'image/png' }] } as IMessage;

		await notifyAuthorOnReaction(imageMessage, { user: reactor, reaction: ':smile:', room });

		expect(parseMessageTextPerUserStub.calledWith('', imageMessage, sinon.match({ _id: 'author' }))).to.be.true;
		expect(i18nTStub.calledWith('Reaction_Notification', sinon.match({ message: 'User_uploaded_image' }))).to.be.true;
	});

	it('keeps the message text unescaped, since the notification body is plain text', async () => {
		parseMessageTextPerUserStub.resolves("I'll merge <this> & that");

		await notifyAuthorOnReaction(message, { user: reactor, reaction: ':smile:', room });

		expect(
			i18nTStub.calledWith(
				'Reaction_Notification',
				sinon.match({ message: "I'll merge <this> & that", interpolation: { escapeValue: false } }),
			),
		).to.be.true;
	});

	it('presents the reactor as the sender of the notification', async () => {
		await notifyAuthorOnReaction(message, { user: reactor, reaction: ':smile:', room });

		const { message: notifiedMessage } = notifyDesktopUserStub.firstCall.firstArg;
		expect(notifiedMessage.u).to.deep.equal({ _id: 'reactor', username: 'reactor', name: 'Reactor' });
	});
});
