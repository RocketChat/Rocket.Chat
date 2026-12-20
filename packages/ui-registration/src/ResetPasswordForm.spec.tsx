import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';

import { ResetPasswordForm } from './ResetPasswordForm.js';

it('should keep the submit button disabled while the reset request is pending', async () => {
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

	fireEvent.change(emailInput, {
		target: { value: 'test@example.com' },
	});

	await act(async () => {
		fireEvent.click(submitButton);
	});

	await waitFor(() => {
		expect(sendRequest).toHaveBeenCalledTimes(1);
	});

	try {
		expect(submitButton).toBeDisabled();
	} finally {
		await act(async () => {
			resolveRequest();
		});
	}

	await waitFor(() => {
		expect(submitButton).toBeEnabled();
	});
});
