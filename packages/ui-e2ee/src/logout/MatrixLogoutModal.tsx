import {
	Button,
	ButtonGroup,
	FieldGroup,
	LinkButton,
	Modal,
	ModalClose,
	ModalContent,
	ModalFooter,
	ModalFooterControllers,
	ModalHeader,
	ModalTitle,
	Text,
} from '@rocket.chat/fuselage';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import EncryptionNotices from '../layout/EncryptionNotices.js';
import MatrixRecoveryInput from '../recovery/MatrixRecoveryInput.js';
import MatrixRecoveryKey from '../recovery/MatrixRecoveryKey.js';
import { logoutNotices } from './logoutNotices.js';
import { useMatrixLogout, type MatrixLogoutReview } from './useMatrixLogout.js';

export type MatrixLogoutModalProps = {
	device: string;
	reset: boolean;
	initial?: MatrixLogoutReview;
	onCancel: () => void;
	onExit: () => void;
};

const MatrixLogoutModal = ({ device, reset, initial, onCancel, onExit }: MatrixLogoutModalProps) => {
	const { t } = useTranslation();
	const id = useId();
	const [checking, setChecking] = useState(false);
	const { state, run, direct, canCheck, manage } = useMatrixLogout(device, reset, onCancel, onExit, initial);
	const refresh = () => void run({ type: 'refresh' });
	if (state.status === 'save') {
		return <MatrixRecoveryKey recoveryKey={state.recoveryKey} onSaved={() => run({ type: 'saved' })} onDismiss={refresh} />;
	}
	const { status, list, notice, proof } = state;
	const setup = status === 'unprotected' && list?.canSign;
	const offerSetup = setup && !reset && !notice;
	const title = () => {
		if (status === 'finishing') return t('Federation_Matrix_Logout_finishing_title');
		if (offerSetup) return t('Federation_Matrix_Logout_keep_history');
		if (!reset && (direct || proof)) return t('Federation_Matrix_Logout_question');
		if (status === 'loading' || proof) return t('Federation_Matrix_Logout_confirm');
		return t('Federation_Matrix_Logout_title');
	};
	const managementLink = () => {
		if (status === 'restore-pending') return { href: '/account/security#matrix-restore', label: t('Federation_Matrix_Restore_history') };
		const label = status === 'identity-changed' ? t('Federation_Matrix_Devices') : t('Federation_Matrix_Recovery_open');
		return { href: '/account/security#matrix-devices', label };
	};
	const { href, label } = managementLink();
	const confirm = () => {
		if (proof) return run({ type: 'confirm', proof });
		if (direct && list) return run({ type: 'logout', list });
	};

	return (
		<Modal data-testid='matrix-logout' aria-labelledby={id}>
			<ModalHeader>
				<ModalTitle id={id}>{title()}</ModalTitle>
				<ModalClose aria-label={t('Close')} title={t('Close')} onPress={onCancel} />
			</ModalHeader>
			<ModalContent>
				<FieldGroup>
					{reset && <Text>{t('Federation_Matrix_Logout_reset')}</Text>}
					<EncryptionNotices notices={[logoutNotices({ status, list, reset, notice }, t)]} />
					{canCheck &&
						(checking || reset ? (
							<MatrixRecoveryInput
								checkOnly
								onRecover={(key) => {
									setChecking(false);
									return run({ type: 'check', key });
								}}
							/>
						) : (
							<Text>
								<LinkButton data-testid='matrix-logout-open-check' onPress={() => setChecking(true)}>
									{t('Federation_Matrix_Logout_check_my_key')}
								</LinkButton>
							</Text>
						))}
					{setup && (
						<Button variant='primary' data-testid='matrix-logout-setup' onPress={() => run({ type: 'setup' })}>
							{t('Federation_Matrix_Setup_recovery')}
						</Button>
					)}
					{manage && !offerSetup && !checking && (
						<ButtonGroup wrap>
							{status === 'incomplete' && (
								<Button variant='primary' data-testid='matrix-logout-backup' onPress={() => run({ type: 'backup' })}>
									{t('Federation_Matrix_Logout_retry')}
								</Button>
							)}
							<Button is='a' href={href} onPress={onCancel}>
								{label}
							</Button>
							<Button data-testid='matrix-logout-refresh' onPress={refresh}>
								{t('Federation_Matrix_Refresh_devices')}
							</Button>
						</ButtonGroup>
					)}
				</FieldGroup>
			</ModalContent>
			<ModalFooter>
				<ModalFooterControllers wrap>
					<Button variant='secondary' data-testid='matrix-logout-cancel' onPress={onCancel}>
						{t('Cancel')}
					</Button>
					{checking && <Button onPress={() => setChecking(false)}>{t('Back')}</Button>}
					{!checking && (proof || direct) && (
						<Button variant={reset ? 'primary' : 'danger'} data-testid='matrix-logout-confirm' onPress={confirm}>
							{reset ? t('Reset_E2EE_password') : t('Federation_Matrix_Logout_confirm')}
						</Button>
					)}
					{!checking && !proof && !direct && status !== 'loading' && (
						<Button variant={reset ? 'danger' : 'secondary-danger'} data-testid='matrix-logout-anyway' onPress={onExit}>
							{reset ? t('Federation_Matrix_Logout_reset_anyway') : t('Federation_Matrix_Logout_anyway')}
						</Button>
					)}
				</ModalFooterControllers>
			</ModalFooter>
		</Modal>
	);
};

export default MatrixLogoutModal;
