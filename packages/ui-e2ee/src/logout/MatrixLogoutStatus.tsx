import type { MatrixDeviceList } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { Callout, FieldGroup, Text } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import MatrixBackupStatus from '../recovery/MatrixBackupStatus.js';
import type { MatrixLogoutNotice } from './useMatrixLogout.js';

export type MatrixLogoutStatusProps = {
	status: keyof typeof messages;
	list?: MatrixDeviceList;
	reset?: boolean;
	notice?: MatrixLogoutNotice;
};

const messages = {
	'loading': 'Loading',
	'finishing': 'Federation_Matrix_Logout_finishing',
	'offline': 'Federation_Matrix_Logout_offline',
	'revoked': 'Federation_Matrix_Device_revoked',
	'identity-reset': 'Federation_Matrix_Own_identity_reset',
	'local-keys-missing': 'Federation_Matrix_Local_keys_missing',
	'identity-changed': 'Federation_Matrix_Own_identity_changed',
	'unprotected': 'E2E_room_recovery_off',
	'unsaved': 'Federation_Matrix_Recovery_key_not_saved',
	'stale': 'Federation_Matrix_Backup_stale',
	'locked': 'E2E_room_recovery_locked',
	'rotating': 'Federation_Matrix_Logout_rotating',
	'incomplete': 'Federation_Matrix_Backup_incomplete',
	'restore-pending': 'Federation_Matrix_Restore_pending',
	'delivery-unavailable': 'Federation_Matrix_Offline_delivery_unavailable',
	'unconfirmed': 'Federation_Matrix_Logout_unconfirmed',
	'ready': 'Federation_Matrix_Logout_key_reminder',
	'normal': 'Federation_Matrix_Logout_other_device',
	'verified': 'Federation_Matrix_Logout_verified',
} as const;

const deviceLabels: Partial<Record<MatrixLogoutStatusProps['status'], string>> = {
	normal: 'matrix-logout-other-device',
	ready: 'matrix-logout-last-device',
};

const notices = {
	'check-error': 'Federation_Matrix_Logout_check_error',
	'setup-error': 'Federation_Matrix_Setup_interrupted',
	'backup-error': 'Federation_Matrix_Backup_error',
	'changed': 'Federation_Matrix_Logout_changed',
	'key-only': 'Federation_Matrix_Logout_key_only',
} as const;

const needsWarning = (status: MatrixLogoutStatusProps['status'], reset: boolean | undefined) => {
	if (status === 'loading' || status === 'finishing' || status === 'verified') return false;
	return reset || (status !== 'ready' && status !== 'normal');
};

const MatrixLogoutStatus = ({ list, status, reset, notice }: MatrixLogoutStatusProps) => {
	const { t } = useTranslation();
	const warn = needsWarning(status, reset);
	const unrecoverable = status === 'unprotected' && list && !list.canSign && !list.devices.some((device) => device.status === 'active');
	const progress = status === 'incomplete' && list?.backupState;
	const deliveryWarning = !reset && status === 'delivery-unavailable';
	const setupWarning = !reset && status === 'unprotected' && list?.canSign;
	const showMessage =
		!unrecoverable &&
		!deliveryWarning &&
		!setupWarning &&
		status !== 'verified' &&
		status !== 'restore-pending' &&
		!progress &&
		!(status === 'unconfirmed' && notice);
	const warning = () => {
		if (reset) return t('Federation_Matrix_Logout_warning');
		if (deliveryWarning) return t(messages['delivery-unavailable']);
		if (setupWarning && list) {
			const last = !list.devices.some((device) => device.deviceId !== list.currentDeviceId && device.status === 'active');
			return t(last ? 'Federation_Matrix_Logout_no_recovery' : 'Federation_Matrix_Logout_without_backup');
		}
		return t('Federation_Matrix_Logout_risk');
	};

	return (
		<FieldGroup data-testid='matrix-logout-status' data-status={status} role='status'>
			{warn && (
				<Callout type={reset ? 'danger' : 'warning'} data-testid='matrix-logout-warning'>
					{warning()}
				</Callout>
			)}
			{status === 'verified' && (
				<Callout type='success' data-testid='matrix-logout-verified'>
					{t(messages.verified)}
				</Callout>
			)}
			{progress && <MatrixBackupStatus state={progress} failed />}
			{list?.backupState?.restorePending && (
				<Callout type='warning' data-testid='matrix-restore-pending'>
					{t(messages['restore-pending'])}
				</Callout>
			)}
			{unrecoverable && <Text data-testid='matrix-history-unavailable'>{t('Federation_Matrix_Recovery_unavailable')}</Text>}
			{showMessage && <Text data-testid={deviceLabels[status]}>{t(messages[status])}</Text>}
			{notice && (
				<Callout type={notice === 'changed' || notice === 'key-only' ? 'warning' : 'danger'} data-testid={`matrix-logout-${notice}`}>
					{t(notices[notice])}
				</Callout>
			)}
		</FieldGroup>
	);
};

export default MatrixLogoutStatus;
