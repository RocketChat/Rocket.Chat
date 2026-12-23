import { FieldGroup, TextInput, Field, FieldLabel, FieldRow, FieldError } from '@rocket.chat/fuselage-forms';
import { GenericModal } from '@rocket.chat/ui-client';
import { useEffect } from 'react';
import { useForm, Controller, useFormState } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { handleVerificationCodePaste } from '../../lib/2fa/utils';
import type { OnConfirm } from './TwoFactorModal';
import { Method } from './TwoFactorModal';

export type TwoFactorTotpModalProps = {
	onConfirm: OnConfirm;
	onClose: () => void;
	onDismiss?: () => void;
	invalidAttempt?: boolean;
};

type TwoFactorTotpFormData = {
	code: string;
};

const TwoFactorTotpModal = ({ onConfirm, onClose, onDismiss, invalidAttempt }: TwoFactorTotpModalProps) => {
	const { t } = useTranslation();

	const { control, handleSubmit, setError, setValue, clearErrors } = useForm<TwoFactorTotpFormData>({
		defaultValues: { code: '' },
	});
	const { errors, isSubmitting } = useFormState({ control });

	useEffect(() => {
		if (invalidAttempt) {
			setError('code', {
				type: 'manual',
				message: t('Invalid_two_factor_code'),
			});
		}
	}, [invalidAttempt, setError, t]);

	const onSubmit = handleSubmit(async ({ code }) => {
		try {
			await onConfirm(code, Method.TOTP);
		} catch (error) {
			setError('code', {
				type: 'manual',
				message: t('Invalid_two_factor_code'),
			});
			setValue('code', '');
		}
	});

	return (
		<GenericModal
			onSubmit={onSubmit}
			onCancel={onClose}
			confirmText={t('Verify')}
			title={t('Enter_TOTP_password')}
			onClose={onClose}
			onDismiss={onDismiss}
			variant='warning'
			confirmDisabled={isSubmitting}
			tagline={t('Two-factor_authentication')}
			icon={null}
		>
			<FieldGroup>
				<Field>
					<FieldLabel>{t('Enter_the_code_provided_by_your_authentication_app_to_continue')}</FieldLabel>
					<FieldRow>
						<Controller
							name='code'
							control={control}
							rules={{ required: t('Required_field', { field: t('Code') }) }}
							render={({ field: { onChange, ...fieldProps } }) => (
								<TextInput
									{...fieldProps}
									onChange={(e) => {
										clearErrors('code');
										onChange(e);
									}}
									onPaste={(e) => {
										handleVerificationCodePaste(e, (value) => {
											clearErrors('code');
											onChange(value);
										});
									}}
									placeholder={t('Enter_code_here')}
									autoComplete='one-time-code'
									inputMode='numeric'
									disabled={isSubmitting}
									error={errors.code?.message}
								/>
							)}
						/>
					</FieldRow>
					{errors.code && <FieldError>{errors.code.message}</FieldError>}
				</Field>
			</FieldGroup>
		</GenericModal>
	);
};

export default TwoFactorTotpModal;
