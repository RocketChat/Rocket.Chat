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

it.each(['', '   '])('shows a required field error for blank email input %j without sending a request', async (email) => {
	const { input, sendConfirmation } = await submitEmail(email);

	expect(await screen.findByText('registration.component.form.requiredField')).toBeInTheDocument();
	expect(input).toHaveAttribute('aria-invalid', 'true');
	expect(input).toHaveAccessibleDescription('registration.component.form.requiredField');
	expect(sendConfirmation).not.toHaveBeenCalled();
});

it.each([
	'not-an-email',
	'user@@example.com',
	'first last@example.com',
	'a..b@example.com',
	'.first@example.com',
	'last.@example.com',
	'user@bad..de',
	'"first last@example.com',
])('rejects malformed address %s', async (email) => {
	const { input, sendConfirmation } = await submitEmail(email);

	expect(await screen.findByText('registration.component.form.invalidEmail')).toBeInTheDocument();
	expect(input).toHaveAttribute('aria-invalid', 'true');
	expect(input).toHaveAccessibleDescription('registration.component.form.invalidEmail');
	expect(sendConfirmation).not.toHaveBeenCalled();
});

it.each([
	'test@example.com',
	"o'brien@example.com",
	'"first last"@example.com',
	'user@bücher.de',
	'first.last+tag@example.com',
	'josé@example.org',
])('requests a confirmation email once for %s', async (email) => {
	const { input, sendConfirmation } = await submitEmail(email);

	expect(await screen.findByText('registration.page.emailVerification.sent')).toBeInTheDocument();
	expect(input).not.toHaveAttribute('aria-describedby');
	expect(sendConfirmation).toHaveBeenCalledTimes(1);
	expect(sendConfirmation).toHaveBeenCalledWith({ email });
});

it('trims surrounding whitespace before validating and submitting the email', async () => {
	const { sendConfirmation } = await submitEmail('  test@example.com  ');

	expect(await screen.findByText('registration.page.emailVerification.sent')).toBeInTheDocument();
	expect(sendConfirmation).toHaveBeenCalledTimes(1);
	expect(sendConfirmation).toHaveBeenCalledWith({ email: 'test@example.com' });
});
