import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import IntegrationsTable from './IntegrationsTable';

test('should send the search text exactly as the user typed it', async () => {
	const getIntegrations = jest.fn((_params: { name?: string }) => ({
		integrations: [],
		offset: 0,
		items: 0,
		count: 0,
		total: 0,
	}));

	render(<IntegrationsTable />, {
		wrapper: mockAppRoot().withEndpoint('GET', '/v1/integrations.list', getIntegrations).build(),
	});

	await userEvent.type(screen.getByRole('textbox'), 'deploy-bot');

	await waitFor(() => expect(getIntegrations).toHaveBeenCalledWith(expect.objectContaining({ name: 'deploy-bot' })), { timeout: 3000 });
});
