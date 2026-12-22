import { FieldGroup, TextInput, Field, FieldLabel, FieldRow, FieldError, ButtonGroup, Button, Callout } from '@rocket.chat/fuselage';
import { Form, FormContainer, FormFooter, FormHeader, FormSubtitle, FormTitle, ActionLink } from '@rocket.chat/layout';
import { validateEmail } from '@rocket.chat/tools';
import { useId } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { useLoginSendEmailConfirmation } from './hooks/useLoginSendEmailConfirmation.js';

const emailAtom = /^[\p{L}\p{M}\p{N}!#$%&'*+/=?^_`{|}~-]+$/u;
const quotedLocalPart = /^"(?:[^"\\\p{Cc}]|\\[^\p{Cc}])+"$/u;
const domainLabel = /^[\p{L}\p{N}](?:[\p{L}\p{M}\p{N}-]{0,61}[\p{L}\p{M}\p{N}])?$/u;

// Existing accounts can have quoted local parts or internationalized addresses.
const isConfirmationEmail = (value: string): boolean => {
	if (!validateEmail(value)) {
		return false;
	}

	const [local, domain] = value.split('@');
	const validLocal = quotedLocalPart.test(local) || local.split('.').every((part) => emailAtom.test(part));

	return validLocal && domain.split('.').every((label) => domainLabel.test(label));
};

export const EmailConfirmationForm = ({ email, onBackToLogin }: { email?: string; onBackToLogin: () => void }) => {
	const { t } = useTranslation();
	const emailErrorId = useId();

	const initialEmail = email?.trim() ?? '';

	const {
		register,
		handleSubmit,
		formState: { errors },
	} = useForm<{
		email: string;
	}>({
		defaultValues: {
			email: validateEmail(initialEmail) ? initialEmail : '',
		},
	});

	const sendEmail = useLoginSendEmailConfirmation();

	return (
		<Form
			onSubmit={handleSubmit((data) => {
				if (sendEmail.isPending) {
					return;
				}
				sendEmail.mutate({ email: data.email });
			})}
		>
			<FormHeader>
				<FormTitle>{t('registration.component.form.confirmation')}</FormTitle>
				<FormSubtitle>{t('registration.page.emailVerification.subTitle')}</FormSubtitle>
			</FormHeader>
			<FormContainer>
				<FieldGroup disabled={sendEmail.isPending || sendEmail.isSuccess}>
					<Field>
						<FieldLabel htmlFor='email'>{t('registration.component.form.email')}*</FieldLabel>
						<FieldRow>
							<TextInput
								{...register('email', {
									setValueAs: (value: string) => value.trim(),
									required: t('registration.component.form.requiredField'),
									validate: (value) => isConfirmationEmail(value) || t('registration.component.form.invalidEmail'),
								})}
								error={errors.email?.message}
								aria-invalid={Boolean(errors.email)}
								aria-describedby={errors.email ? emailErrorId : undefined}
								placeholder={t('registration.component.form.emailPlaceholder')}
								id='email'
							/>
						</FieldRow>
						{errors.email && <FieldError id={emailErrorId}>{errors.email.message}</FieldError>}
					</Field>
				</FieldGroup>
				{sendEmail.isSuccess && (
					<FieldGroup>
						<Callout type='success'>{t('registration.page.emailVerification.sent')}</Callout>
					</FieldGroup>
				)}
			</FormContainer>
			<FormFooter>
				<ButtonGroup>
					<Button loading={sendEmail.isPending} type='submit' variant='primary'>
						{t('registration.component.form.sendConfirmationEmail')}
					</Button>
				</ButtonGroup>

				<ActionLink
					onClick={(): void => {
						onBackToLogin();
					}}
				>
					{t('registration.page.register.back')}
				</ActionLink>
			</FormFooter>
		</Form>
	);
};

export default EmailConfirmationForm;
