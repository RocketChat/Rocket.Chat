/* oxlint-disable @typescript-eslint/no-empty-function */
import { describe, it, mock } from 'node:test';

import { expect } from 'chai';

const loadEmail = (settingsValue: boolean, isGroupChat = true) => {
	mock.module('@rocket.chat/tools', { exports: { escapeHTML: (str: string) => str } });
	mock.module('../../callbacks', { exports: { callbacks: { run: () => {} } } });
	mock.module('../../i18n', { exports: { i18n: { t: (trans: string) => trans } } });
	mock.module('../../rooms/roomCoordinator', {
		exports: {
			roomCoordinator: {
				getRoomDirectives: () => ({
					isGroupChat: () => isGroupChat,
				}),
				getRoomName: () => '',
			},
		},
	});
	mock.module('../email/api', { exports: { getTemplate: () => {}, send: () => {}, replace: () => {} } });
	mock.module('../../../settings', { exports: { settings: { get: () => settingsValue, watch: () => {} } } });
	mock.module('../../metrics', { exports: { metrics: {} } });
	mock.module('../../utils/getURL', { exports: { getURL: () => {} } });
	delete require.cache[require.resolve('./email')];
	// oxlint-disable-next-line @typescript-eslint/no-require-imports
	const email = require('./email');
	mock.restoreAll();
	return email;
};

const message = {
	u: {
		name: 'rocket.cat',
		username: 'rocket.cat',
	},
};

const room = {
	fname: 'room',
	name: 'room',
	t: 'p',
};

describe('getEmailContent', () => {
	it('should return preview string for encrypted message', async () => {
		const { getEmailContent } = loadEmail(true);

		const result = await getEmailContent({
			message: { ...message, t: 'e2e' },
			user: undefined,
			room,
		});
		expect(result).to.be.equal('Encrypted_message_preview_unavailable');
	});

	it('should return header for encrypted message if Email_notification_show_message is turned off', async () => {
		const { getEmailContent } = loadEmail(false);

		const result = await getEmailContent({
			message: { ...message, t: 'e2e' },
			user: undefined,
			room,
		});
		expect(result).to.be.equal('User_sent_a_message_on_channel');
	});

	describe('thread replies', () => {
		it('should say the message was sent in a thread on the channel', async () => {
			const { getEmailContent } = loadEmail(false);

			const result = await getEmailContent({ message: { ...message, msg: 'hi', tmid: 'thread-id' }, user: undefined, room });
			expect(result).to.be.equal('User_sent_a_message_in_thread_on_channel');
		});

		it('should say the message was sent to you in a thread for a direct message', async () => {
			const { getEmailContent } = loadEmail(false, false);

			const result = await getEmailContent({ message: { ...message, msg: 'hi', tmid: 'thread-id' }, user: undefined, room });
			expect(result).to.be.equal('User_sent_a_message_in_thread_to_you');
		});

		it('should say files were uploaded in a thread on the channel', async () => {
			const { getEmailContent } = loadEmail(false);

			const result = await getEmailContent({
				message: { ...message, tmid: 'thread-id', files: [{ name: 'a.png' }, { name: 'b.png' }] },
				user: undefined,
				room,
			});
			expect(result).to.be.equal('User_uploaded_files_in_thread_on_channel');
		});

		it('should keep the channel wording for messages outside a thread', async () => {
			const { getEmailContent } = loadEmail(false);

			const result = await getEmailContent({ message: { ...message, msg: 'hi' }, user: undefined, room });
			expect(result).to.be.equal('User_sent_a_message_on_channel');
		});
	});
});
