import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { CustomFieldsForm as ActualCustomFieldsForm } from '@rocket.chat/ui-client';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ComponentProps } from 'react';

import { RegisterForm } from './RegisterForm.js';
import type ActualRegisterPasswordFields from './RegisterPasswordFields.js';

const onCustomFieldsRender = jest.fn();
const onPasswordFieldsRender = jest.fn();

jest.mock('@rocket.chat/ui-client', () => {
	const actual = jest.requireActual('@rocket.chat/ui-client');
	return {
		...actual,
		CustomFieldsForm: (props: ComponentProps<typeof ActualCustomFieldsForm>) => {
			onCustomFieldsRender();
			return <actual.CustomFieldsForm {...props} />;
		},
	};
});

jest.mock('./RegisterPasswordFields.js', () => {
	const actual = jest.requireActual<{ default: typeof ActualRegisterPasswordFields }>('./RegisterPasswordFields.js');
	return {
		__esModule: true,
		default: (props: ComponentProps<typeof ActualRegisterPasswordFields>) => {
			onPasswordFieldsRender();
			return <actual.default {...props} />;
		},
	};
});

const buildWrapper = () =>
	mockAppRoot()
		.withSetting('Accounts_RequireNameForSignUp', true)
		.withSetting('Accounts_RequirePasswordConfirmation', true)
		.withSetting('Accounts_ManuallyApproveNewUsers', false)
		.withSetting('Accounts_Password_Policy_Enabled', true)
		.withSetting('Accounts_Password_Policy_MinLength', 6)
		.withSetting('Accounts_Password_Policy_AtLeastOneLowercase', false)
		.withSetting('Accounts_Password_Policy_AtLeastOneUppercase', false)
		.withSetting('Accounts_Password_Policy_AtLeastOneNumber', false)
		.withSetting('Accounts_Password_Policy_AtLeastOneSpecialCharacter', false)
		.build();

beforeEach(() => {
	onCustomFieldsRender.mockClear();
	onPasswordFieldsRender.mockClear();
});

it('should not re-render RegisterForm or unrelated fields while typing', async () => {
	render(<RegisterForm setLoginRoute={jest.fn()} />, { wrapper: buildWrapper() });

	await waitFor(() => {
		expect(screen.queryByTestId('password-verifier-skeleton')).not.toBeInTheDocument();
	});

	const customFieldsBeforeTyping = onCustomFieldsRender.mock.calls.length;
	const passwordFieldsBeforeTyping = onPasswordFieldsRender.mock.calls.length;

	await userEvent.type(screen.getByLabelText('registration.component.form.name', { exact: false }), 'Alice');
	await userEvent.type(screen.getByLabelText('registration.component.form.email', { exact: false }), 'alice@example.com');
	await userEvent.type(screen.getByLabelText('registration.component.form.username', { exact: false }), 'alice');

	expect(onCustomFieldsRender).toHaveBeenCalledTimes(customFieldsBeforeTyping);
	expect(onPasswordFieldsRender).toHaveBeenCalledTimes(passwordFieldsBeforeTyping);

	await userEvent.type(screen.getByLabelText('registration.component.form.password', { exact: false }), 'secret1');

	expect(screen.getByLabelText('registration.component.form.confirmPassword', { exact: false })).toBeEnabled();
	expect(onCustomFieldsRender).toHaveBeenCalledTimes(customFieldsBeforeTyping);
});

it('should enable password confirmation when policy is met and validate mismatch via getValues', async () => {
	render(<RegisterForm setLoginRoute={jest.fn()} />, { wrapper: buildWrapper() });

	await waitFor(() => {
		expect(screen.queryByTestId('password-verifier-skeleton')).not.toBeInTheDocument();
	});

	const passwordInput = screen.getByLabelText('registration.component.form.password', { exact: false });
	const confirmInput = screen.getByLabelText('registration.component.form.confirmPassword', { exact: false });

	expect(confirmInput).toBeDisabled();

	await userEvent.type(passwordInput, '123');
	expect(confirmInput).toBeDisabled();

	await userEvent.type(passwordInput, '456');
	expect(confirmInput).toBeEnabled();

	await userEvent.type(confirmInput, 'mismatch');
	await userEvent.click(screen.getByRole('button', { name: 'registration.component.form.joinYourTeam' }));

	expect(await screen.findByText('registration.component.form.invalidConfirmPass')).toBeInTheDocument();
});

it('should clear and re-trigger password complexity error without one-keystroke lag after failed submit', async () => {
	render(<RegisterForm setLoginRoute={jest.fn()} />, { wrapper: buildWrapper() });

	await waitFor(() => {
		expect(screen.queryByTestId('password-verifier-skeleton')).not.toBeInTheDocument();
	});

	const passwordInput = screen.getByLabelText('registration.component.form.password', { exact: false });

	await userEvent.type(passwordInput, '12345');
	await userEvent.click(screen.getByRole('button', { name: 'registration.component.form.joinYourTeam' }));

	expect(await screen.findByText('Password_must_meet_the_complexity_requirements')).toBeInTheDocument();

	await userEvent.type(passwordInput, '6');
	await waitFor(() => {
		expect(screen.queryByText('Password_must_meet_the_complexity_requirements')).not.toBeInTheDocument();
	});

	await userEvent.type(passwordInput, '{Backspace}');
	expect(await screen.findByText('Password_must_meet_the_complexity_requirements')).toBeInTheDocument();
});
