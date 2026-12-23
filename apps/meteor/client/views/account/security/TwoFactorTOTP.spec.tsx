import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import TwoFactorTOTP from './TwoFactorTOTP';

it('should remove hyphens when pasting a verification code during TOTP setup', async () => {
	const validateTotp = jest.fn().mockResolvedValue({ codes: ['ABCDEFGH'] });
	const wrapper = mockAppRoot()
		.withJohnDoe({ services: { totp: { enabled: false, hashedBackup: [], secret: '' } } })
		.withTranslations('en', 'core', {
			'Two-factor_authentication_via_TOTP': 'Two-factor authentication via TOTP',
			'Enter_code_provided_by_authentication_app': 'Enter code provided by authentication app',
			'Verify': 'Verify',
		})
		.withEndpoint('POST', '/v1/users.enableTotp', () => ({
			secret: 'SECRET',
			url: 'otpauth://totp/Rocket.Chat:john?secret=SECRET',
		}))
		.withEndpoint('POST', '/v1/users.validateTotp', validateTotp)
		.build();

	render(<TwoFactorTOTP />, { wrapper });

	await userEvent.click(screen.getByRole('checkbox', { name: 'Two-factor authentication via TOTP' }));

	const input = await screen.findByLabelText('Enter code provided by authentication app');
	await userEvent.click(input);
	await userEvent.paste('123-456');

	expect(input).toHaveValue('123456');

	await userEvent.click(screen.getByRole('button', { name: 'Verify' }));

	await waitFor(() => expect(validateTotp).toHaveBeenCalledWith({ code: '123456' }));
});
