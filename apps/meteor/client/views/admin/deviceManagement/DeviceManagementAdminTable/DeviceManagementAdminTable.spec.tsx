import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import DeviceManagementAdminTable from './DeviceManagementAdminTable';

const setupTable = () => {
	// 60 devices match, so there are 3 pages of 25
	const listSessions = jest.fn((_params: { filter?: string; offset?: number }) => ({
		sessions: [],
		count: 25,
		offset: 0,
		total: 60,
	}));

	render(<DeviceManagementAdminTable />, {
		wrapper: mockAppRoot().withEndpoint('GET', '/v1/sessions/list.all', listSessions).build(),
	});

	return listSessions;
};

test('should request the second page of the search results', async () => {
	const listSessions = setupTable();

	await userEvent.type(screen.getByRole('textbox'), 'chrome');
	await waitFor(() => expect(listSessions).toHaveBeenCalledWith(expect.objectContaining({ filter: 'chrome' })), { timeout: 3000 });

	await userEvent.click(await screen.findByRole('button', { name: 'Page 2' }));

	await waitFor(() => expect(listSessions).toHaveBeenLastCalledWith(expect.objectContaining({ filter: 'chrome', offset: 25 })), {
		timeout: 3000,
	});
});

test('should go back to the first page when the search text changes', async () => {
	const listSessions = setupTable();

	await userEvent.click(await screen.findByRole('button', { name: 'Page 2' }));
	await waitFor(() => expect(listSessions).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 25 })), { timeout: 3000 });

	await userEvent.type(screen.getByRole('textbox'), 'chrome');

	await waitFor(() => expect(listSessions).toHaveBeenLastCalledWith(expect.objectContaining({ filter: 'chrome', offset: 0 })), {
		timeout: 3000,
	});
	expect(await screen.findByRole('button', { name: 'Page 1' })).toBeDisabled();
});
