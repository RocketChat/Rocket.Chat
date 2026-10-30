import {
	FieldGroup,
	TextInput,
	Field,
	FieldLabel,
	FieldRow,
	FieldError,
	FieldLink,
	PasswordInput,
	ButtonGroup,
	Button,
	Callout,
} from '@rocket.chat/fuselage';
import { Form, FormContainer, FormFooter, FormHeader, FormTitle, ActionLink } from '@rocket.chat/layout';
import { useDocumentTitle } from '@rocket.chat/ui-client';
import { useLoginWithPassword, useRouter, useSearchParameter, useSetting } from '@rocket.chat/ui-contexts';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Trans, useTranslation } from 'react-i18next';

import EmailConfirmationForm from './EmailConfirmationForm.js';
import LoginServices from './LoginServices.js';
import type { DispatchLoginRouter } from './hooks/useLoginRouter.js';

const LOGIN_SUBMIT_ERRORS = {
	'error-user-is-not-activated': {
		type: 'warning',
		i18n: 'registration.page.registration.waitActivationWarning',
	},
	'error-app-user-is-not-allowed-to-login': {
		type: 'danger',
		i18n: 'registration.page.login.errors.AppUserNotAllowedToLogin',
	},
	'error-login-blocked-for-ip': {
		type: 'danger',
		i18n: 'registration.page.login.errors.loginBlockedForIp',
	},
	'error-login-blocked-for-user': {
		type: 'danger',
		i18n: 'registration.page.login.errors.loginBlockedForUser',
	},
	'error-license-user-limit-reached': {
		type: 'warning',
		i18n: 'registration.page.login.errors.licenseUserLimitReached',
	},
	'error-invalid-email': {
		type: 'danger',
		i18n: 'registration.page.login.errors.invalidEmail',
	},
	'error-invalid-username': {
		type: 'danger',
		i18n: 'registration.page.login.errors.invalidUsername',
	},
	'error-oauth-login-failed': {
		type: 'danger',
		i18n: 'registration.page.login.errors.serviceLoginFailed',
	},
	'error-passkey-invalid': {
		type: 'danger',
		i18n: 'registration.page.login.errors.passkeyInvalid',
	},
	'passkey-failed': {
		type: 'danger',
		i18n: 'registration.page.login.errors.passkeyFailed',
	},
} as const;

export type LoginErrors = keyof typeof LOGIN_SUBMIT_ERRORS | 'totp-canceled' | string;

export type LoginErrorState = [error: LoginErrors, message?: string] | undefined;

export type LoginFormProps = { setLoginRoute: DispatchLoginRouter };

export const LoginForm = ({ setLoginRoute }: LoginFormProps) => {
	const {
		register,
		handleSubmit,
		setError,
		watch,
		clearErrors,
		getValues,
		formState: { errors },
	} = useForm<{ usernameOrEmail: string; password: string }>();

	const watchUsernameOrEmail = watch('usernameOrEmail');
	const watchPassword = watch('password');

	useEffect(() => {
		if (watchUsernameOrEmail) {
			clearErrors('password');
		}
	}, [watchUsernameOrEmail, clearErrors]);

	useEffect(() => {
		if (watchPassword) {
			clearErrors('usernameOrEmail');
		}
	}, [watchPassword, clearErrors]);

	const { t } = useTranslation();
	const formLabelId = useId();
	const [errorOnSubmit, setErrorOnSubmit] = useState<LoginErrorState>(undefined);
	const router = useRouter();
	const oauthError = useSearchParameter('oauthError');

	useEffect(() => {
		if (!oauthError) {
			return;
		}

		setErrorOnSubmit([oauthError]);
		const { oauthError: _, ...search } = router.getSearchParameters();
		router.navigate({ pathname: router.getLocationPathname(), search }, { replace: true });
	}, [oauthError, router, setErrorOnSubmit]);
	const isResetPasswordAllowed = useSetting('Accounts_PasswordReset', true);
	const login = useLoginWithPassword();
	const showFormLogin = useSetting('Accounts_ShowFormLogin', true);

	const usernameOrEmailPlaceholder = useSetting('Accounts_EmailOrUsernamePlaceholder', '');
	const passwordPlaceholder = useSetting('Accounts_PasswordPlaceholder', '');

	useDocumentTitle(t('registration.component.login'), false);

	const loginMutation = useMutation({
		mutationFn: (formData: { usernameOrEmail: string; password: string }) => {
			return login(formData.usernameOrEmail, formData.password);
		},
		onError: (error: any) => {
			if (error.error === 'user-not-found' || error.error === 401 || error.reason === 'User not found') {
				setError('password', {
					type: 'user-not-found',
					message: t('registration.page.login.errors.wrongCredentials'),
				});
				return;
			}

			if ([error.error, error.errorType].includes('error-invalid-email')) {
				setError('usernameOrEmail', { type: 'invalid-email', message: t('registration.page.login.errors.invalidEmail') });
				return;
			}

			if ('error' in error && error.error !== 403) {
				setErrorOnSubmit([error.error, error.reason]);
			}
		},
	});

	const usernameId = useId();
	const passwordId = useId();
	const loginFormRef = useRef<HTMLElement>(null);

	useEffect(() => {
		if (loginFormRef.current) {
			loginFormRef.current.focus();
		}
	}, [errorOnSubmit]);

	const renderErrorOnSubmit = ([error, message]: Exclude<LoginErrorState, undefined>) => {
		if (Object.hasOwn(LOGIN_SUBMIT_ERRORS, error)) {
			const { type, i18n } = LOGIN_SUBMIT_ERRORS[error as Exclude<LoginErrors, string>];
			return (
				<Callout id={`${usernameId}-error`} aria-live='assertive' type={type}>
					{t(i18n)}
				</Callout>
			);
		}

		if (error === 'totp-canceled') {
			return null;
		}

		if (message) {
			return (
				<Callout id={`${usernameId}-error`} aria-live='assertive' type='danger'>
					{message}
				</Callout>
			);
		}
		return null;
	};

	if (errors.usernameOrEmail?.type === 'invalid-email') {
		return <EmailConfirmationForm onBackToLogin={() => clearErrors('usernameOrEmail')} email={getValues('usernameOrEmail')} />;
	}

	const hasAuthError = errors.password?.type === 'user-not-found';

	return (
		<Form
			tabIndex={-1}
			ref={loginFormRef}
			aria-labelledby={formLabelId}
			aria-describedby='welcomeTitle'
			onSubmit={handleSubmit(async (data) => loginMutation.mutate(data))}
		>
			<FormHeader>
				<FormTitle id={formLabelId}>{t('registration.component.login')}</FormTitle>
				{!showFormLogin && errorOnSubmit && renderErrorOnSubmit(errorOnSubmit)}
			</FormHeader>
			{showFormLogin && (
				<>
					<FormContainer>
						<FieldGroup disabled={loginMutation.isPending}>
							<Field>
								<FieldLabel required htmlFor={usernameId}>
									{t('registration.component.form.emailOrUsername')}
								</FieldLabel>
								<FieldRow>
									<TextInput
										{...register('usernameOrEmail', {
											required: t('Required_field', { field: t('registration.component.form.emailOrUsername') }),
										})}
										autoCapitalize='none'
										autoCorrect='off'
										placeholder={usernameOrEmailPlaceholder || t('registration.component.form.emailPlaceholder')}
										error={errors.usernameOrEmail?.message || (hasAuthError ? errors.password?.message : undefined)}
										aria-invalid={errors.usernameOrEmail || hasAuthError || errorOnSubmit ? 'true' : 'false'}
										aria-describedby={`${usernameId}-error`}
										id={usernameId}
									/>
								</FieldRow>
								{errors.usernameOrEmail && (
									<FieldError role='alert' id={`${usernameId}-error`}>
										{errors.usernameOrEmail.message}
									</FieldError>
								)}
							</Field>
							<Field>
								<FieldLabel required htmlFor={passwordId}>
									{t('registration.component.form.password')}
								</FieldLabel>
								<FieldRow>
									<PasswordInput
										{...register('password', {
											required: t('Required_field', { field: t('registration.component.form.password') }),
										})}
										placeholder={passwordPlaceholder}
										error={errors.password?.message}
										aria-invalid={errors.password || errorOnSubmit ? 'true' : 'false'}
										aria-describedby={`${passwordId}-error`}
										id={passwordId}
									/>
								</FieldRow>
								{errors.password && (
									<FieldError role='alert' id={`${passwordId}-error`}>
										{errors.password.message}
									</FieldError>
								)}
								{isResetPasswordAllowed && (
									<FieldRow justify='end'>
										<FieldLink
											href='#'
											onClick={(e): void => {
												e.preventDefault();
												setLoginRoute('reset-password');
											}}
										>
											<Trans i18nKey='registration.page.login.forgot'>Forgot your password?</Trans>
										</FieldLink>
									</FieldRow>
								)}
							</Field>
						</FieldGroup>
						{errorOnSubmit && <FieldGroup disabled={loginMutation.isPending}>{renderErrorOnSubmit(errorOnSubmit)}</FieldGroup>}
					</FormContainer>
					<FormFooter>
						<ButtonGroup>
							<Button loading={loginMutation.isPending} type='submit' variant='primary'>
								{t('registration.component.login')}
							</Button>
						</ButtonGroup>
						<p>
							<Trans i18nKey='registration.page.login.register'>
								New here? <ActionLink onClick={(): void => setLoginRoute('register')}>Create an account</ActionLink>
							</Trans>
						</p>
					</FormFooter>
				</>
			)}
			<LoginServices disabled={loginMutation.isPending} setError={setErrorOnSubmit} />
		</Form>
	);
};

export default LoginForm;
