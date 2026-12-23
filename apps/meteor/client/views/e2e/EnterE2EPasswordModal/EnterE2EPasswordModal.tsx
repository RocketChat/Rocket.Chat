import { Box, PasswordInput, Field, FieldGroup, FieldRow, FieldError, FieldLink, Stack } from '@rocket.chat/fuselage';
import { GenericModal } from '@rocket.chat/ui-client';
import { useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { useProtectMatrixLogout } from '../../../hooks/useProtectMatrixLogout';
import { useResetE2EPasswordMutation } from '../../hooks/useResetE2EPasswordMutation';

const isInvalidE2EEPasswordError = (error: unknown): boolean =>
	typeof error === 'object' && error !== null && 'name' in error && error.name === 'OperationError';

export type EnterE2EPasswordModalProps = {
	onConfirm: (password: string, signal: AbortSignal) => void | Promise<void>;
	onClose: () => void;
	onCancel: () => void;
};

const EnterE2EPasswordModal = ({ onConfirm, onClose, onCancel }: EnterE2EPasswordModalProps) => {
	const { t } = useTranslation();
	const dispatchToastMessage = useToastMessageDispatch();
	const [confirmResetPassword, setConfirmResetPassword] = useState(false);
	const attempt = useRef<AbortController | null>(null);
	useLayoutEffect(() => () => attempt.current?.abort(), []);
	const resetE2EPassword = useResetE2EPasswordMutation({ options: { onSettled: () => onClose() } });
	const reset = useProtectMatrixLogout(() => resetE2EPassword.mutate(), 'reset');

	const {
		handleSubmit,
		control,
		setFocus,
		setError,
		formState: { errors, isSubmitting },
	} = useForm({
		defaultValues: {
			password: '',
		},
	});

	const handleValidatePassword = handleSubmit(async ({ password }) => {
		if (attempt.current) return;
		const controller = new AbortController();
		attempt.current = controller;
		try {
			await onConfirm(password, controller.signal);
		} catch (error) {
			if (controller.signal.aborted) return;
			if (isInvalidE2EEPasswordError(error)) {
				setError('password', { message: t('Incorrect_encryption_password') });
				return;
			}
			dispatchToastMessage({ type: 'error', message: error });
			onClose();
		} finally {
			attempt.current = null;
		}
	});

	const passwordInputId = useId();

	useEffect(() => {
		setFocus('password');
	}, [setFocus]);

	if (confirmResetPassword) {
		return (
			<GenericModal
				variant='warning'
				title={t('Reset_E2EE_password')}
				icon='warning'
				confirmText={t('Reset_E2EE_password')}
				onClose={onClose}
				onCancel={onClose}
				onConfirm={reset}
			>
				<Box is='p'>{t('Reset_E2EE_password_description')}</Box>
			</GenericModal>
		);
	}

	return (
		<GenericModal
			onSubmit={handleValidatePassword}
			confirmLoading={isSubmitting}
			confirmDisabled={isSubmitting}
			variant='warning'
			title={t('Enter_E2E_password')}
			icon='warning'
			cancelText={t('Do_It_Later')}
			confirmText={t('Enable_encryption')}
			onClose={() => {
				attempt.current?.abort();
				onClose();
			}}
			onCancel={() => {
				attempt.current?.abort();
				onCancel();
			}}
		>
			<Stack gap={24}>
				<Box>{t('E2E_password_request_text')}</Box>
				<FieldGroup>
					<Field>
						<FieldRow>
							<Controller
								name='password'
								control={control}
								rules={{ required: t('Invalid_pass') }}
								render={({ field, fieldState: { error, invalid } }) => (
									<PasswordInput
										{...field}
										error={error?.message}
										aria-invalid={invalid ? 'true' : 'false'}
										aria-required='true'
										aria-describedby={error ? `${passwordInputId}-error` : undefined}
										placeholder={t('Please_enter_E2EE_password')}
									/>
								)}
							/>
						</FieldRow>
						{errors.password && (
							<FieldError id={`${passwordInputId}-error`} role='alert'>
								{errors.password.message}
							</FieldError>
						)}
						<FieldRow justify='end'>
							<FieldLink
								href='#'
								target={undefined}
								onClick={(e) => {
									e.preventDefault();
									if (!isSubmitting) setConfirmResetPassword(true);
								}}
							>
								{t('Forgot_E2EE_Password')}
							</FieldLink>
						</FieldRow>
					</Field>
				</FieldGroup>
			</Stack>
		</GenericModal>
	);
};

export default EnterE2EPasswordModal;
