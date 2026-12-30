import type { MatrixDeviceList } from '@rocket.chat/e2ee-matrix/MatrixClient';
import type { TFunction } from 'i18next';

import type { EncryptionNotice } from '../layout/EncryptionNoticeItem.js';
import type { EncryptionNoticeGroup } from '../layout/EncryptionNotices.js';
import { backupNotices } from '../recovery/backupNotices.js';
import type { MatrixLogoutNotice } from './useMatrixLogout.js';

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

const deviceLabels: Partial<Record<keyof typeof messages, string>> = {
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

const needsWarning = (status: keyof typeof messages, reset: boolean | undefined) => {
	if (status === 'loading' || status === 'finishing' || status === 'verified') return false;
	return reset || (status !== 'ready' && status !== 'normal');
};

type LogoutState = {
	status: keyof typeof messages;
	list?: MatrixDeviceList;
	reset?: boolean;
	notice?: MatrixLogoutNotice;
};

const warningText = ({ status, list, reset }: LogoutState, t: TFunction) => {
	if (reset) return t('Federation_Matrix_Logout_warning');
	if (status === 'delivery-unavailable') return t(messages[status]);
	if (status === 'unprotected' && list?.canSign) {
		const last = !list.devices.some(({ deviceId, status }) => deviceId !== list.currentDeviceId && status === 'active');
		return last ? t('Federation_Matrix_Logout_no_recovery') : t('Federation_Matrix_Logout_without_backup');
	}
	return t('Federation_Matrix_Logout_risk');
};

const statusNotice = ({ status, list, reset, notice }: LogoutState, t: TFunction): EncryptionNotice | undefined => {
	switch (status) {
		case 'verified':
		case 'restore-pending':
			return;
		case 'incomplete':
			if (list?.backupState) return;
			break;
		case 'unconfirmed':
			if (notice) return;
			break;
		case 'delivery-unavailable':
			if (!reset) return;
			break;
		case 'unprotected':
			if (!reset && list?.canSign) return;
			if (list && !list.canSign && !list.devices.some((device) => device.status === 'active')) {
				return { id: 'matrix-history-unavailable', type: 'text', text: t('Federation_Matrix_Recovery_unavailable') };
			}
	}
	return { id: deviceLabels[status], type: 'text', text: t(messages[status]) };
};

/** What signing out now would do to the encrypted messages of this account. */
export const logoutNotices = (state: LogoutState, t: TFunction): EncryptionNoticeGroup => {
	const { status, list, reset, notice } = state;
	const items: (EncryptionNotice | EncryptionNoticeGroup | undefined | false)[] = [
		needsWarning(status, reset) && { id: 'matrix-logout-warning', type: reset ? 'danger' : 'warning', text: warningText(state, t) },
		status === 'verified' && { id: 'matrix-logout-verified', type: 'success', text: t(messages.verified) },
		status === 'incomplete' && list?.backupState && backupNotices({ state: list.backupState, failed: true }, t),
		list?.backupState?.restorePending && { id: 'matrix-restore-pending', type: 'warning', text: t(messages['restore-pending']) },
		statusNotice(state, t),
		notice && {
			id: `matrix-logout-${notice}`,
			type: notice === 'changed' || notice === 'key-only' ? 'warning' : 'danger',
			text: t(notices[notice]),
		},
	];
	return {
		id: 'matrix-logout-status',
		status,
		announce: 'status',
		notices: items.filter((item): item is EncryptionNotice | EncryptionNoticeGroup => Boolean(item)),
	};
};
