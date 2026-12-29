import { FieldGroup, FieldRow, FieldLink } from '@rocket.chat/fuselage';
import { GenericModal, SecretField } from '@rocket.chat/ui-client';
import { useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useProtectMatrixLogout } from '@rocket.chat/ui-e2ee/logout/useProtectMatrixLogout';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import ModalBody from '../../../components/ModalBody';
import ModalParagraph from '../../../components/ModalParagraph';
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
		formState: { isSubmitting },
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
				<ModalParagraph>{t('Reset_E2EE_password_description')}</ModalParagraph>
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
			<ModalBody>
				<ModalParagraph>{t('E2E_password_request_text')}</ModalParagraph>
				<FieldGroup>
					<Controller
						name='password'
						control={control}
						rules={{ required: t('Invalid_pass') }}
						render={({ field: { ref, name, value, onChange, onBlur }, fieldState: { error } }) => (
							<SecretField
								ref={ref}
								name={name}
								value={value}
								onChange={onChange}
								onBlur={onBlur}
								error={error?.message}
								required
								placeholder={t('Please_enter_E2EE_password')}
							>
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
							</SecretField>
						)}
					/>
				</FieldGroup>
			</ModalBody>
		</GenericModal>
	);
};

export default EnterE2EPasswordModal;
