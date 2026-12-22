import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import { EmailConfirmationForm } from './EmailConfirmationForm.js';

const submitEmail = async (email: string) => {
	const user = userEvent.setup();
	const sendConfirmation = jest.fn();

	render(<EmailConfirmationForm onBackToLogin={jest.fn()} />, {
		wrapper: mockAppRoot().withEndpoint('POST', '/v1/users.sendConfirmationEmail', sendConfirmation).build(),
	});

	const input = screen.getByRole('textbox');
	if (email) {
		await user.type(input, email);
	}
	await user.click(screen.getByRole('button', { name: 'registration.component.form.sendConfirmationEmail' }));

	return { input, sendConfirmation };
};

it('shows a required field error for an empty email without sending a request', async () => {
	const { input, sendConfirmation } = await submitEmail('');

	expect(await screen.findByText('registration.component.form.requiredField')).toBeInTheDocument();
	expect(input).toHaveAttribute('aria-invalid', 'true');
	expect(input).toHaveAccessibleDescription('registration.component.form.requiredField');
	expect(sendConfirmation).not.toHaveBeenCalled();
});

it('rejects a malformed email before requesting a confirmation email', async () => {
	const { input, sendConfirmation } = await submitEmail('not-an-email');

	expect(await screen.findByText('registration.component.form.invalidEmail')).toBeInTheDocument();
	expect(input).toHaveAttribute('aria-invalid', 'true');
	expect(input).toHaveAccessibleDescription('registration.component.form.invalidEmail');
	expect(sendConfirmation).not.toHaveBeenCalled();
});

it('requests a confirmation email once for a valid address', async () => {
	const { input, sendConfirmation } = await submitEmail('test@example.com');

	expect(await screen.findByText('registration.page.emailVerification.sent')).toBeInTheDocument();
	expect(input).not.toHaveAttribute('aria-describedby');
	expect(sendConfirmation).toHaveBeenCalledTimes(1);
	expect(sendConfirmation).toHaveBeenCalledWith({ email: 'test@example.com' });
});
