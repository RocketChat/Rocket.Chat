import { Field, FieldError, FieldLabel, FieldRow, PasswordInput } from '@rocket.chat/fuselage';
import { PasswordVerifier } from '@rocket.chat/ui-client';
import { usePasswordPolicy, usePasswordPolicyOptions } from '@rocket.chat/ui-contexts';
import { useId, useMemo } from 'react';
import { useWatch } from 'react-hook-form';
import type { Control, FieldErrors, UseFormGetValues, UseFormRegister } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import type { LoginRegisterPayload } from './RegisterForm.js';

type RegisterPasswordFieldsProps = {
	control: Control<LoginRegisterPayload>;
	register: UseFormRegister<LoginRegisterPayload>;
	getValues: UseFormGetValues<LoginRegisterPayload>;
	errors: FieldErrors<LoginRegisterPayload>;
	requiresPasswordConfirmation: boolean;
	passwordPlaceholder: string;
	passwordConfirmationPlaceholder: string;
};

/**
 * Password and confirmation fields for user registration, scoping live complexity checks to password updates.
 */
const RegisterPasswordFields = ({
	control,
	register,
	getValues,
	errors,
	requiresPasswordConfirmation,
	passwordPlaceholder,
	passwordConfirmationPlaceholder,
}: RegisterPasswordFieldsProps) => {
	const { t } = useTranslation();
	const passwordVerifierId = useId();
	const passwordId = useId();
	const passwordConfirmationId = useId();

	const password = useWatch({ control, name: 'password', defaultValue: '' });
	const passwordPolicyOptions = usePasswordPolicyOptions();
	const verifyPasswordPolicy = usePasswordPolicy(passwordPolicyOptions);
	const passwordIsValid = useMemo(() => verifyPasswordPolicy(password).valid, [password, verifyPasswordPolicy]);

	return (
		<>
			<Field>
				<FieldLabel required htmlFor={passwordId}>
					{t('registration.component.form.password')}
				</FieldLabel>
				<FieldRow>
					<PasswordInput
						{...register('password', {
							required: t('Required_field', { field: t('registration.component.form.password') }),
							validate: (val: string) =>
								verifyPasswordPolicy(val || '').valid ? true : t('Password_must_meet_the_complexity_requirements'),
						})}
						error={errors.password?.message}
						aria-required='true'
						aria-invalid={errors.password ? 'true' : undefined}
						id={passwordId}
						placeholder={passwordPlaceholder || t('Create_a_password')}
						aria-describedby={`${passwordVerifierId} ${passwordId}-error`}
					/>
				</FieldRow>
				{errors?.password && (
					<FieldError role='alert' id={`${passwordId}-error`}>
						{errors.password.message}
					</FieldError>
				)}
				<PasswordVerifier password={password} id={passwordVerifierId} />
			</Field>
			{requiresPasswordConfirmation && (
				<Field>
					<FieldLabel required htmlFor={passwordConfirmationId}>
						{t('registration.component.form.confirmPassword')}
					</FieldLabel>
					<FieldRow>
						<PasswordInput
							{...register('passwordConfirmation', {
								required: t('Required_field', { field: t('registration.component.form.confirmPassword') }),
								deps: ['password'],
								validate: (val: string) => (getValues('password') === val ? true : t('registration.component.form.invalidConfirmPass')),
							})}
							error={errors.passwordConfirmation?.message}
							aria-required='true'
							aria-invalid={errors.passwordConfirmation ? 'true' : 'false'}
							id={passwordConfirmationId}
							aria-describedby={`${passwordConfirmationId}-error`}
							placeholder={passwordConfirmationPlaceholder || t('Confirm_password')}
							disabled={!passwordIsValid}
						/>
					</FieldRow>
					{errors.passwordConfirmation && (
						<FieldError role='alert' id={`${passwordConfirmationId}-error`}>
							{errors.passwordConfirmation.message}
						</FieldError>
					)}
				</Field>
			)}
		</>
	);
};

export default RegisterPasswordFields;
