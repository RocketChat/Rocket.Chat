import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import RealTimeMonitoringPage from './RealTimeMonitoringPage';

it('should show the refresh interval the manager picks', async () => {
	render(<RealTimeMonitoringPage />, { wrapper: mockAppRoot().build() });

	const refreshInterval = screen.getByLabelText('Update_every');

	await userEvent.click(refreshInterval);
	await userEvent.click(await screen.findByRole('option', { name: '30 seconds' }));

	expect(refreshInterval).toHaveTextContent('30 seconds');
});
