import type { MatrixDeviceList } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { useLogout, useSetting } from '@rocket.chat/ui-contexts';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import type { EncryptionNotice, EncryptionNoticeAction } from '../layout/EncryptionNoticeItem.js';
import { useProtectMatrixLogout } from '../logout/useProtectMatrixLogout.js';
import type { MatrixDeviceState, MatrixDeviceStatus } from './useMatrixDevices.js';

const notices = {
	'setup-error': { type: 'warning', id: 'matrix-setup-error', key: 'Federation_Matrix_Setup_interrupted' },
	'recovery-error': { type: 'danger', id: 'matrix-recovery-error', key: 'Federation_Matrix_Recovery_error' },
	'key-rejected': { type: 'danger', id: 'matrix-recovery-error', key: 'Federation_Matrix_Recovery_key_rejected' },
	'restore-error': { type: 'danger', id: 'matrix-restore-error', key: 'Federation_Matrix_Restore_error' },
	'reset-error': { type: 'danger', id: 'matrix-reset-error', key: 'Federation_Matrix_Reset_error' },
	'reset': { type: 'success', id: 'matrix-identity-reset', key: 'Federation_Matrix_Reset_success' },
	'saved': { type: 'info', id: 'matrix-recovery-saved', key: 'Federation_Matrix_Recovery_setup_complete' },
	'cancelled': { type: 'info', id: 'matrix-rotation-cancelled', key: 'Federation_Matrix_Recovery_replacement_cancelled' },
	'sent': { type: 'success', id: 'matrix-secrets-sent', key: 'Federation_Matrix_Secrets_sent' },
	'received': { type: 'success', id: 'matrix-secrets-received', key: 'Federation_Matrix_Secrets_received' },
	'backup-error': { type: 'danger', id: 'matrix-backup-error', key: 'Federation_Matrix_Backup_error' },
	'rotation-error': { type: 'danger', id: 'matrix-rotation-error', key: 'Federation_Matrix_Rotation_error' },
	'rotation-changed': { type: 'warning', id: 'matrix-rotation-error', key: 'Federation_Matrix_Rotation_changed' },
	'rotated': { type: 'success', id: 'matrix-rotation-complete', key: 'Federation_Matrix_Rotation_complete' },
} as const;

const rotationLabels = {
	preparing: 'Federation_Matrix_Rotation_preparing',
	ready: 'Federation_Matrix_Rotation_ready',
	committing: 'Federation_Matrix_Rotation_committing',
} as const;

const getMessage = (state: Exclude<MatrixDeviceStatus, string>, nativeEnabled: boolean) => {
	const { notice, list, offline } = state;
	if (typeof notice === 'object' && 'cancelled' in notice) {
		if (offline || !list?.hasBackupKey || !list.backupVersion || list.backupStale || list.backupState?.rotation) return;
		return list.backupVersion === notice.cancelled ? notices.rotated : notices.cancelled;
	}
	if (typeof notice !== 'string' || notice === 'requested') return;
	if (notice === 'setup-error' && list?.recoveryEnabled) return;
	if ((notice === 'rotated' || notice === 'saved') && (offline || list?.backupStale || !list?.recoveryEnabled)) return;
	if (notice === 'key-rejected' && !nativeEnabled) {
		return { ...notices[notice], key: 'Federation_Matrix_Recovery_key_rejected_without_native' } as const;
	}
	return notices[notice];
};

const stateNotices = {
	revoked: { type: 'danger', id: 'matrix-device-revoked', key: 'Federation_Matrix_Device_revoked' },
	preparing: { type: 'info', id: undefined, key: rotationLabels.preparing },
	committing: { type: 'info', id: undefined, key: rotationLabels.committing },
	unconfirmed: { type: 'warning', id: undefined, key: 'Federation_Matrix_Revoke_unconfirmed' },
} as const;

export const resetNotice = (
	reason: 'identity-reset' | 'local-keys-missing',
	signOut: EncryptionNoticeAction,
	t: TFunction,
): EncryptionNotice => {
	const missing = reason === 'local-keys-missing';
	return {
		id: missing ? 'matrix-local-keys-missing' : 'matrix-device-revoked',
		type: 'danger',
		text: missing ? t('Federation_Matrix_Local_keys_missing') : t('Federation_Matrix_Own_identity_reset'),
		actions: [signOut],
	};
};

type DeviceNoticesContext = { t: TFunction; nativeEnabled: boolean; signOut: EncryptionNoticeAction };

const restoreNotice = ({ notice, list }: Exclude<MatrixDeviceStatus, string>, t: TFunction): EncryptionNotice | undefined => {
	if (list?.backupState?.restorePending) {
		return { id: 'matrix-restore-pending', type: 'warning', announce: true, text: t('Federation_Matrix_Restore_pending') };
	}
	if (typeof notice !== 'number') return;
	return {
		id: 'matrix-restored',
		type: 'success',
		announce: true,
		text: `${t('Federation_Matrix_Keys_restored')}: ${notice}. ${t('Federation_Matrix_Restore_scope')}`,
	};
};

const inventoryNotices = (state: Exclude<MatrixDeviceStatus, string>, { t, nativeEnabled }: DeviceNoticesContext) => {
	const { list, notice, pollFailed, offline } = state;
	const message = getMessage(state, nativeEnabled);
	const rotation = list?.backupState?.rotation;
	const items: (EncryptionNotice | undefined | false)[] = [
		list?.notificationPending && {
			id: 'matrix-notification-pending',
			type: 'warning',
			text: t('Federation_Matrix_Notification_pending'),
		},
		offline && { id: 'matrix-devices-offline', type: 'warning', text: t('Federation_Matrix_Device_error') },
		pollFailed && !offline && { type: 'warning', text: t('Federation_Matrix_Secrets_poll_error') },
		message && { id: message.id, type: message.type, announce: true, text: t(message.key) },
		notice === 'requested' &&
			list && {
				id: 'matrix-secrets-requested',
				type: 'info',
				announce: true,
				text: t('Federation_Matrix_Secrets_requested', { deviceId: list.currentDeviceId }),
			},
		typeof notice === 'object' &&
			'revoked' in notice && {
				id: 'matrix-revoke-success',
				type: 'info',
				announce: true,
				text: `${t('Federation_Matrix_Revoke_success')}: ${notice.revoked}`,
			},
		restoreNotice(state, t),
		!offline &&
			!rotation &&
			list?.offlineDelivery === 'unavailable' && {
				id: 'matrix-offline-delivery-unavailable',
				type: 'warning',
				text: t('Federation_Matrix_Offline_delivery_unavailable'),
			},
		list?.backupStale && { id: 'matrix-backup-stale', type: 'warning', text: t('Federation_Matrix_Backup_stale') },
		rotation && {
			id: 'matrix-rotation-status',
			type: 'warning',
			text: list?.backupStale ? t('Federation_Matrix_Rotation_stale') : t(rotationLabels[rotation]),
		},
	];
	return items.filter((item): item is EncryptionNotice => Boolean(item));
};

export const deviceNotices = (state: MatrixDeviceStatus, context: DeviceNoticesContext): EncryptionNotice[] => {
	if (typeof state !== 'string') return inventoryNotices(state, context);
	if (state === 'loading') return [];
	if (state === 'identity-reset' || state === 'local-keys-missing') return [resetNotice(state, context.signOut, context.t)];
	const { type, id, key } = stateNotices[state];
	return [{ id, type, text: context.t(key) }];
};

export const useSignOutToVerify = (): EncryptionNoticeAction => {
	const { t } = useTranslation();
	return { label: t('Federation_Matrix_Sign_out_to_verify'), onPress: useProtectMatrixLogout(useLogout()) };
};

/** Leaves out the outcome of the last action when the dialog that started it already shows it. */
export const useDeviceNotices = (state: MatrixDeviceState, hideOutcome = false) => {
	const { t } = useTranslation();
	const nativeEnabled = useSetting('E2E_Enable', true);
	const signOut = useSignOutToVerify();
	if (typeof state === 'object' && 'recoveryKey' in state) return [];
	const shown = hideOutcome && typeof state === 'object' ? { ...state, notice: undefined } : state;
	return deviceNotices(shown, { t, nativeEnabled, signOut });
};

type DeviceAccess = { offline?: boolean; missingSigner: boolean; pending: boolean };

/** What is wrong with the way this device can read the account's messages. */
export const accessNotices = (
	list: MatrixDeviceList,
	{ offline, missingSigner, pending }: DeviceAccess,
	t: TFunction,
): EncryptionNotice[] => {
	if (!offline && list.recoveryEnabled !== undefined && !list.devices.some(({ status }) => status === 'active')) {
		if (!list.recoveryEnabled) {
			return [{ id: 'matrix-history-unavailable', type: 'danger', text: t('Federation_Matrix_Recovery_unavailable') }];
		}
		if (pending) return [{ type: 'info', text: t('Federation_Matrix_Recovery_last_device') }];
	}

	const notices: EncryptionNotice[] = [];
	if (missingSigner) notices.push({ type: 'warning', text: t('Federation_Matrix_Signing_device_missing') });
	if (pending) notices.push({ type: 'info', text: t('Federation_Matrix_Device_pending') });
	return notices;
};

export const signingNotice = (list: MatrixDeviceList, busy: boolean, onRetry: (() => void) | undefined, t: TFunction): EncryptionNotice => {
	const status = list.signingTransferPending ? t('Federation_Matrix_Signing_pending') : t('Federation_Matrix_Signing_incomplete');
	const needsBackup = list.recoveryEnabled && (!list.hasBackupKey || list.backupStale);
	return {
		id: 'matrix-signing-incomplete',
		type: list.signingTransferPending ? 'info' : 'warning',
		announce: true,
		text: onRetry
			? [status, needsBackup ? t('Federation_Matrix_Retry_signing_backup') : t('Federation_Matrix_Retry_signing_hint')]
			: status,
		actions: onRetry && [{ id: 'matrix-retry-signing', label: t('Federation_Matrix_Retry_signing'), disabled: busy, onPress: onRetry }],
	};
};
