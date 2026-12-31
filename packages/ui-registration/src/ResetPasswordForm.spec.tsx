import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import { ResetPasswordForm } from './ResetPasswordForm.js';

it('should keep the submit button disabled while the reset request is pending', async () => {
	const user = userEvent.setup();

	let resolveRequest!: () => void;

	const pendingRequest = new Promise<void>((resolve) => {
		resolveRequest = resolve;
	});

	const sendRequest = jest.fn(async () => {
		await pendingRequest;
		return null;
	});

	render(<ResetPasswordForm setLoginRoute={jest.fn()} />, {
		wrapper: mockAppRoot().withEndpoint('POST', '/v1/users.forgotPassword', sendRequest).build(),
	});

	const emailInput = screen.getByRole('textbox');

	const submitButton = screen.getByRole('button', {
		name: 'registration.page.resetPassword.sendInstructions',
	});

	await user.type(emailInput, 'test@example.com');
	await user.click(submitButton);

	try {
		await waitFor(() => {
			expect(sendRequest).toHaveBeenCalledTimes(1);
		});

		await waitFor(() => {
			expect(submitButton).toBeDisabled();
		});
	} finally {
		resolveRequest();
	}

	await waitFor(() => {
		expect(submitButton).toBeEnabled();
	});
});
