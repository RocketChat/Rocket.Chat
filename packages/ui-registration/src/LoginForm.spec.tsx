import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';

import { LoginForm } from './LoginForm.js';

const renderAfterOAuth = (oauthError: string, { showFormLogin = true } = {}) => {
	const navigate = jest.fn();

	const { container } = render(<LoginForm setLoginRoute={jest.fn()} />, {
		wrapper: mockAppRoot()
			.withSetting('Accounts_ShowFormLogin', showFormLogin)
			.withRouter({
				navigate,
				getLocationPathname: () => '/home',
				getSearchParameters: () => ({ oauthError, layout: 'embedded' }),
			})
			.build(),
	});

	return { navigate, container };
};

it('should show why an OAuth sign-in was refused and take the reason out of the address', () => {
	const { navigate } = renderAfterOAuth('error-invalid-username');

	expect(screen.getByText('registration.page.login.errors.invalidUsername')).toBeInTheDocument();
	expect(navigate).toHaveBeenCalledWith({ pathname: '/home', search: { layout: 'embedded' } }, { replace: true });
});

it('should show a failed OAuth sign-in when the workspace hides the password form', () => {
	renderAfterOAuth('error-oauth-login-failed', { showFormLogin: false });

	expect(screen.queryByLabelText('registration.component.form.emailOrUsername', { exact: false })).not.toBeInTheDocument();
	expect(screen.getByText('registration.page.login.errors.serviceLoginFailed')).toBeInTheDocument();
});

it('should show no error message for an error code in the address that the form does not know', () => {
	const { container } = renderAfterOAuth('toString');

	// oxlint-disable-next-line testing-library/no-container, testing-library/no-node-access -- an empty error callout has no role or text to query by
	expect(container.querySelector('[aria-live="assertive"]')).toBeNull();
	expect(screen.getByRole('button', { name: 'registration.component.login' })).toBeInTheDocument();
});

const renderLoginForm = (registrationMode: 'Public' | 'Disabled' | 'Secret URL') => {
	render(<LoginForm setLoginRoute={jest.fn()} />, {
		wrapper: mockAppRoot()
			.withSetting('Accounts_ShowFormLogin', true)
			.withSetting('Accounts_RegistrationForm', registrationMode)
			.withRouter({
				navigate: jest.fn(),
				getLocationPathname: () => '/home',
				getSearchParameters: () => ({}),
			})
			.build(),
	});
};

// The mock i18n answers with the key when a translation is missing, so match the English text or the key.
const registerLinkName = /create an account|registration\.page\.login\.register/i;

it('should hide the create an account link when registration is disabled', () => {
	renderLoginForm('Disabled');

	expect(screen.queryByRole('link', { name: registerLinkName })).not.toBeInTheDocument();
});

it('should show the create an account link when registration is open to everyone', () => {
	renderLoginForm('Public');

	expect(screen.getByRole('link', { name: registerLinkName })).toBeInTheDocument();
});

it('should hide the create an account link when registration needs a secret URL', () => {
	renderLoginForm('Secret URL');

	expect(screen.queryByRole('link', { name: registerLinkName })).not.toBeInTheDocument();
});
