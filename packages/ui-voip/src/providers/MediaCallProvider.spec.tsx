import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, waitFor } from '@testing-library/react';

import MediaCallProvider from './MediaCallProvider';

const loadError = new Error('Failed to fetch dynamically imported module');

jest.mock('./MediaCallSession', () => ({
	__esModule: true,
	get default() {
		throw loadError;
	},
}));

it('keeps the application rendered when the media call session fails to load', async () => {
	const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);

	render(
		<MediaCallProvider>
			<p>Application</p>
		</MediaCallProvider>,
		{ wrapper: mockAppRoot().build() },
	);

	await waitFor(() => expect(consoleError.mock.calls.flat()).toContain(loadError), { timeout: 10_000 });

	expect(screen.getByText('Application')).toBeInTheDocument();
	consoleError.mockRestore();
});
