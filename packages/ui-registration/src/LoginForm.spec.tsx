import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ComponentProps } from 'react';

import { LoginForm } from './LoginForm.js';
import type ActualLoginServices from './LoginServices.js';

const onLoginServicesRender = jest.fn();

jest.mock('./LoginServices.js', () => {
	const actual = jest.requireActual<{ default: typeof ActualLoginServices }>('./LoginServices.js');
	return {
		__esModule: true,
		default: (props: ComponentProps<typeof ActualLoginServices>) => {
			onLoginServicesRender();
			return <actual.default {...props} />;
		},
	};
});

beforeEach(() => {
	onLoginServicesRender.mockClear();
});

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

it('should not re-render LoginForm or LoginServices on keystrokes in usernameOrEmail or password', async () => {
	render(<LoginForm setLoginRoute={jest.fn()} />, {
		wrapper: mockAppRoot().withSetting('Accounts_ShowFormLogin', true).build(),
	});

	const initialRenders = onLoginServicesRender.mock.calls.length;
	expect(initialRenders).toBeGreaterThan(0);

	await userEvent.type(screen.getByLabelText('registration.component.form.emailOrUsername', { exact: false }), 'alice');
	await userEvent.type(screen.getByLabelText('registration.component.form.password', { exact: false }), 'secret');

	expect(onLoginServicesRender).toHaveBeenCalledTimes(initialRenders);
});

it('should clear password error when typing a non-empty usernameOrEmail', async () => {
	render(<LoginForm setLoginRoute={jest.fn()} />, {
		wrapper: mockAppRoot().withSetting('Accounts_ShowFormLogin', true).build(),
	});

	await userEvent.click(screen.getByRole('button', { name: 'registration.component.login' }));
	await waitFor(() => {
		expect(screen.getAllByRole('alert')).toHaveLength(2);
	});

	await userEvent.type(screen.getByLabelText('registration.component.form.emailOrUsername', { exact: false }), 'a');
	await waitFor(() => {
		expect(screen.queryAllByRole('alert')).toHaveLength(0);
	});
});

it('should clear usernameOrEmail error when typing a non-empty password', async () => {
	render(<LoginForm setLoginRoute={jest.fn()} />, {
		wrapper: mockAppRoot().withSetting('Accounts_ShowFormLogin', true).build(),
	});

	await userEvent.click(screen.getByRole('button', { name: 'registration.component.login' }));
	await waitFor(() => {
		expect(screen.getAllByRole('alert')).toHaveLength(2);
	});

	await userEvent.type(screen.getByLabelText('registration.component.form.password', { exact: false }), 's');
	await waitFor(() => {
		expect(screen.queryAllByRole('alert')).toHaveLength(0);
	});
});
