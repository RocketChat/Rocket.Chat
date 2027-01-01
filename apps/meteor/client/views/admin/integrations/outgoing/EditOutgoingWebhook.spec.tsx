import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import EditOutgoingWebhook from './EditOutgoingWebhook';

const createIntegration = jest.fn();

const appRoot = mockAppRoot()
	.withEndpoint('POST', '/v1/integrations.create', createIntegration)
	.withTranslations('en', 'core', {
		Post_as: 'Post as',
		Save: 'Save',
		Trigger_Words: 'Trigger words',
		URLs: 'URLs',
	})
	.build();

const fillField = async (name: string, text: string) => {
	await userEvent.click(screen.getByRole('textbox', { name }));
	await userEvent.paste(text);
};

describe('EditOutgoingWebhook', () => {
	beforeEach(() => {
		createIntegration.mockReset();
		createIntegration.mockResolvedValue({ integration: { _id: 'integration-id' } });
	});

	it('should not send the blank lines of the URLs', async () => {
		render(<EditOutgoingWebhook />, { wrapper: appRoot });

		await fillField('URLs', 'http://one.example\n\nhttp://two.example\n');
		await fillField('Post as', 'rocket.cat');
		await userEvent.click(screen.getByRole('button', { name: 'Save' }));

		await waitFor(() =>
			expect(createIntegration).toHaveBeenCalledWith(expect.objectContaining({ urls: ['http://one.example', 'http://two.example'] })),
		);
	});

	it('should not send empty trigger words', async () => {
		render(<EditOutgoingWebhook />, { wrapper: appRoot });

		await fillField('URLs', 'http://one.example');
		await fillField('Trigger words', 'deploy,,build,');
		await fillField('Post as', 'rocket.cat');
		await userEvent.click(screen.getByRole('button', { name: 'Save' }));

		await waitFor(() => expect(createIntegration).toHaveBeenCalledWith(expect.objectContaining({ triggerWords: ['deploy', 'build'] })));
	});
});
