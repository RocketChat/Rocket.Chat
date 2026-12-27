/* oxlint-disable @typescript-eslint/no-empty-function */
import { describe, it, mock } from 'node:test';

import { expect } from 'chai';

const loadEmail = (settingsValue: boolean, renderMessage: (message: any) => any = () => undefined) => {
	mock.module('@rocket.chat/tools', { exports: { escapeHTML: (str: string) => str } });
	mock.module('../../callbacks', { exports: { callbacks: { run: (_name: string, msg: any) => renderMessage(msg) } } });
	mock.module('../../i18n', { exports: { i18n: { t: (trans: string) => trans } } });
	mock.module('../../rooms/roomCoordinator', {
		exports: {
			roomCoordinator: {
				getRoomDirectives: () => ({
					isGroupChat: () => true,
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

	describe('tokens containing $ replacement patterns', () => {
		const renderWithToken = (text: string) => (msg: any) => ({ ...msg, tokens: [{ token: '=!=TOKEN=!=', text }] });

		[
			['$$ in a code block', 'echo $$'],
			['$& at the start of a token', '$&x'],
			['KaTeX display math', '$$x^2$$'],
		].forEach(([label, tokenText]) => {
			it(`keeps ${label} as written`, async () => {
				const { getEmailContent } = loadEmail(true, renderWithToken(tokenText));

				const result = await getEmailContent({
					message: { ...message, msg: 'before =!=TOKEN=!= after' },
					user: undefined,
					room,
				});

				expect(result).to.include(`before ${tokenText} after`);
			});
		});
	});
});
