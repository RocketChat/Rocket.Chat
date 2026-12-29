import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { withMatrixClient } from '../../../lib/e2ee/tests/withMatrixClient';
import RegisterUsername from './RegisterUsername';

it('should send the custom fields next to the username when the form is submitted', async () => {
	const updateOwnBasicInfo = jest.fn((_params: unknown) => new Promise<never>(() => undefined));

	render(<RegisterUsername />, {
		wrapper: mockAppRoot()
			.wrap(withMatrixClient)
			.withJohnDoe()
			.withSetting('Accounts_CustomFields', JSON.stringify({ customFieldText: { type: 'text', required: false } }))
			.withEndpoint('GET', '/v1/users.getUsernameSuggestion', () => ({ result: 'john.doe' }))
			.withEndpoint('POST', '/v1/users.updateOwnBasicInfo', updateOwnBasicInfo)
			.build(),
	});

	await waitFor(() => expect(screen.getByRole('textbox', { name: 'Username' })).toHaveValue('john.doe'));
	await userEvent.type(screen.getByRole('textbox', { name: 'customFieldText' }), 'value');
	await userEvent.click(screen.getByRole('button', { name: 'Use_this_username' }));

	await waitFor(() =>
		expect(updateOwnBasicInfo).toHaveBeenCalledWith({ data: { username: 'john.doe' }, customFields: { customFieldText: 'value' } }),
	);
});
