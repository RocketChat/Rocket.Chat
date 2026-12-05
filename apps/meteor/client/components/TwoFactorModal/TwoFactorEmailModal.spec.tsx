import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import TwoFactorEmailModal from './TwoFactorEmailModal';

jest.mock('../../../lib/i18n', () => ({
	t: (key: string) => key,
}));

it.each(['error-challenge-expired', 'error-challenge-not-found'])(
	'tells the user to log in again when resending with a challenge that is gone (%s)',
	async (errorType) => {
		const dispatch = jest.fn();
		const wrapper = mockAppRoot()
			.withTranslations('en', 'core', { 'Two-factor_authentication_expired': 'Login expired', 'Cloud_resend_email': 'Resend email' })
			.withEndpoint('POST', '/v1/twoFactorChallenges.sendEmailCode', () => {
				throw Object.assign(new Error(errorType), { errorType });
			})
			.withToastMessageDispatch(dispatch)
			.build();

		render(<TwoFactorEmailModal challengeId='challenge-1' onConfirm={jest.fn()} onClose={jest.fn()} />, { wrapper });

		await userEvent.click(screen.getByRole('button', { name: 'Resend email' }));

		await waitFor(() => expect(dispatch).toHaveBeenCalledWith({ type: 'error', message: 'Login expired' }));
	},
);

it('tells the user a new code is sent at most once a minute when resending succeeds', async () => {
	const dispatch = jest.fn();
	const wrapper = mockAppRoot()
		.withTranslations('en', 'core', { 'Two-factor_email_code_requested': 'One code each minute', 'Cloud_resend_email': 'Resend email' })
		.withEndpoint('POST', '/v1/twoFactorChallenges.sendEmailCode', () => null)
		.withToastMessageDispatch(dispatch)
		.build();

	render(<TwoFactorEmailModal challengeId='challenge-1' onConfirm={jest.fn()} onClose={jest.fn()} />, { wrapper });

	await userEvent.click(screen.getByRole('button', { name: 'Resend email' }));

	await waitFor(() => expect(dispatch).toHaveBeenCalledWith({ type: 'success', message: 'One code each minute' }));
});

it('shows the server reason when resending is rate limited', async () => {
	const dispatch = jest.fn();
	const reason =
		'Too many requests. Please slow down. You must wait 42 seconds before trying this endpoint again. [error-too-many-requests]';
	const wrapper = mockAppRoot()
		.withTranslations('en', 'core', {
			'error-email-send-failed': 'Error trying to send email: {{message}}',
			'Cloud_resend_email': 'Resend email',
		})
		.withEndpoint('POST', '/v1/users.2fa.sendEmailCode', () => {
			throw Object.assign(new Error(), { success: false, error: reason });
		})
		.withToastMessageDispatch(dispatch)
		.build();

	render(<TwoFactorEmailModal emailOrUsername='user' onConfirm={jest.fn()} onClose={jest.fn()} />, { wrapper });

	await userEvent.click(screen.getByRole('button', { name: 'Resend email' }));

	await waitFor(() => expect(dispatch).toHaveBeenCalledWith({ type: 'error', message: `Error trying to send email: ${reason}` }));
});
