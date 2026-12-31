/* oxlint-disable @typescript-eslint/no-empty-function */
import { describe, it, mock } from 'node:test';

import { expect } from 'chai';

const loadEmail = ({ isGroupChat = true } = {}) => {
	mock.module('@rocket.chat/tools', {
		exports: { escapeHTML: (str: string) => str, escapeRegExp: (str: string) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') },
	});
	mock.module('../../callbacks', { exports: { callbacks: { run: () => {} } } });
	mock.module('../../i18n', { exports: { i18n: { t: (trans: string) => trans } } });
	mock.module('../../rooms/roomCoordinator', {
		exports: {
			roomCoordinator: {
				getRoomDirectives: () => ({
					isGroupChat: () => isGroupChat,
				}),
				getRoomName: () => 'room',
				getRouteLink: () => '/group/room',
			},
		},
	});
	mock.module('../email/api', {
		exports: { getTemplate: () => {}, send: () => {}, replace: (subject: string) => subject, inlinecss: (html: string) => html },
	});
	mock.module('../../../settings', {
		exports: {
			settings: {
				// Subject settings resolve to their own id so the test can tell which one was picked
				get: (id: string) => (id.startsWith('Offline_') && id.endsWith('_Email') ? id : false),
				watch: () => {},
			},
		},
	});
	mock.module('../../metrics', { exports: { metrics: {} } });
	mock.module('../../utils/getURL', { exports: { getURL: () => '' } });
	delete require.cache[require.resolve('./email')];
	// oxlint-disable-next-line @typescript-eslint/no-require-imports
	const email = require('./email');
	mock.restoreAll();
	return email;
};

const message = {
	_id: 'message-id',
	msg: 'hello',
	u: {
		_id: 'sender-id',
		name: 'rocket.cat',
		username: 'rocket.cat',
	},
};

const baseArgs = {
	receiver: { username: 'receiver' },
	sender: { _id: 'sender-id' },
	subscription: {},
	room: { _id: 'room-id', name: 'room', t: 'c' },
	emailAddress: 'receiver@example.com',
};

describe('getEmailData subject', () => {
	it('should use the mention subject when the receiver was mentioned', async () => {
		const { getEmailData } = loadEmail();

		const { subject } = await getEmailData({ ...baseArgs, message, isMentioned: true });
		expect(subject).to.be.equal('Offline_Mention_Email');
	});

	it('should use the message subject when the receiver was not mentioned', async () => {
		const { getEmailData } = loadEmail();

		const { subject } = await getEmailData({ ...baseArgs, message, isMentioned: false });
		expect(subject).to.be.equal('Offline_Mention_All_Email');
	});

	it('should use the thread subject for a thread follower who was not mentioned', async () => {
		const { getEmailData } = loadEmail();

		const { subject } = await getEmailData({ ...baseArgs, message: { ...message, tmid: 'thread-id' }, isMentioned: false });
		expect(subject).to.be.equal('Offline_Thread_Email');
	});

	it('should use the thread mention subject when the receiver was mentioned in a thread', async () => {
		const { getEmailData } = loadEmail();

		const { subject } = await getEmailData({ ...baseArgs, message: { ...message, tmid: 'thread-id' }, isMentioned: true });
		expect(subject).to.be.equal('Offline_Mention_Thread_Email');
	});

	it('should use the direct message subjects outside group chats', async () => {
		const { getEmailData } = loadEmail({ isGroupChat: false });

		const { subject: rootSubject } = await getEmailData({ ...baseArgs, message, isMentioned: false });
		const { subject: threadSubject } = await getEmailData({ ...baseArgs, message: { ...message, tmid: 'thread-id' }, isMentioned: false });

		expect(rootSubject).to.be.equal('Offline_DM_Email');
		expect(threadSubject).to.be.equal('Offline_DM_Thread_Email');
	});
});
