import { FieldGroup, TextInput, Field, FieldLabel, FieldRow, FieldError, ButtonGroup, Button, Callout } from '@rocket.chat/fuselage';
import { Form, FormContainer, FormFooter, FormHeader, FormSubtitle, FormTitle, ActionLink } from '@rocket.chat/layout';
import { useId } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { useLoginSendEmailConfirmation } from './hooks/useLoginSendEmailConfirmation.js';

const emailAtom = /^[a-zA-Z0-9!#$%&'*+/=?^_`{|}~\-\u0080-\u{10FFFF}]+$/u;
const quotedLocalPart = /^"(?:[^"\\\p{Cc}]|\\[^\p{Cc}])*"$/u;
const domainLabel = /^[\p{L}\p{N}](?:[\p{L}\p{M}\p{N}\u00B7-]{0,61}[\p{L}\p{M}\p{N}])?$/u;
const addressLiteral = /^\[(?:IPv6:[0-9a-f:.]+|(?:\d{1,3}\.){3}\d{1,3})\]$/i;

const isAddressLiteral = (domain: string): boolean => {
	if (!addressLiteral.test(domain)) {
		return false;
	}

	const address = domain.slice(1, -1);

	if (/^IPv6:/i.test(address)) {
		try {
			new URL(`http://[${address.slice(5)}]/`);
			return true;
		} catch {
			return false;
		}
	}

	return address.split('.').every((part) => Number(part) <= 255);
};

const isDomainName = (domain: string): boolean => {
	if (!/(?:\u200C|\u200D)/u.test(domain)) {
		return domain.split('.').every((label) => domainLabel.test(label));
	}

	const withoutJoiners = domain.replace(/(?:\u200C|\u200D)/gu, '');

	if (!withoutJoiners.split('.').every((label) => domainLabel.test(label))) {
		return false;
	}

	try {
		const { hostname } = new URL(`http://${domain}`);
		return hostname.split('.').every((label) => domainLabel.test(label));
	} catch {
		return false;
	}
};

const isConfirmationEmail = (value: string): boolean => {
	const separator = value.lastIndexOf('@');

	if (separator <= 0 || separator === value.length - 1) {
		return false;
	}

	const local = value.slice(0, separator);
	const domain = value.slice(separator + 1);

	const validLocal =
		quotedLocalPart.test(local) || (!/[\p{Cc}\p{Z}]/u.test(local) && local.split('.').every((part) => emailAtom.test(part)));

	const validDomain = isAddressLiteral(domain) || isDomainName(domain);

	return validLocal && validDomain;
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
			email: isConfirmationEmail(initialEmail) ? initialEmail : '',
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
