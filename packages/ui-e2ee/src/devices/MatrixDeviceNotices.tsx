import { Callout } from '@rocket.chat/fuselage';
import { useSetting } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import MatrixResetNotice from './MatrixResetNotice.js';
import type { MatrixDeviceStatus } from './useMatrixDevices.js';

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

export type MatrixDeviceNoticesProps = { state: MatrixDeviceStatus; hideNotice?: boolean };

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

const MatrixDeviceNotices = ({ state, hideNotice }: MatrixDeviceNoticesProps) => {
	const { t } = useTranslation();
	const nativeEnabled = useSetting('E2E_Enable', true);
	if (typeof state === 'string') {
		if (state === 'loading') return null;
		if (state === 'identity-reset' || state === 'local-keys-missing') return <MatrixResetNotice reason={state} />;
		const { type, id, key } = stateNotices[state];
		return (
			<Callout type={type} data-testid={id}>
				{t(key)}
			</Callout>
		);
	}
	const { list, notice, pollFailed, offline } = state;
	const message = !hideNotice && getMessage(state, nativeEnabled);
	const { rotation, restorePending } = list?.backupState ?? {};

	return (
		<>
			{list?.notificationPending && (
				<Callout type='warning' data-testid='matrix-notification-pending'>
					{t('Federation_Matrix_Notification_pending')}
				</Callout>
			)}
			{offline && (
				<Callout type='warning' data-testid='matrix-devices-offline'>
					{t('Federation_Matrix_Device_error')}
				</Callout>
			)}
			{pollFailed && !offline && <Callout type='warning'>{t('Federation_Matrix_Secrets_poll_error')}</Callout>}
			{message && (
				<Callout type={message.type} role='status' data-testid={message.id}>
					{t(message.key)}
				</Callout>
			)}
			{notice === 'requested' && list && (
				<Callout type='info' role='status' data-testid='matrix-secrets-requested'>
					{t('Federation_Matrix_Secrets_requested', { deviceId: list.currentDeviceId })}
				</Callout>
			)}
			{typeof notice === 'object' && 'revoked' in notice && (
				<Callout type='info' role='status' data-testid='matrix-revoke-success'>
					{t('Federation_Matrix_Revoke_success')}: {notice.revoked}
				</Callout>
			)}
			{restorePending ? (
				<Callout type='warning' role='status' data-testid='matrix-restore-pending'>
					{t('Federation_Matrix_Restore_pending')}
				</Callout>
			) : (
				typeof notice === 'number' && (
					<Callout type='success' role='status' data-testid='matrix-restored'>
						{t('Federation_Matrix_Keys_restored')}: {notice}. {t('Federation_Matrix_Restore_scope')}
					</Callout>
				)
			)}
			{!offline && !rotation && list?.offlineDelivery === 'unavailable' && (
				<Callout type='warning' data-testid='matrix-offline-delivery-unavailable'>
					{t('Federation_Matrix_Offline_delivery_unavailable')}
				</Callout>
			)}
			{list?.backupStale && (
				<Callout type='warning' data-testid='matrix-backup-stale'>
					{t('Federation_Matrix_Backup_stale')}
				</Callout>
			)}
			{rotation && (
				<Callout type='warning' data-testid='matrix-rotation-status' data-rotation={rotation}>
					{list?.backupStale ? t('Federation_Matrix_Rotation_stale') : t(rotationLabels[rotation])}
				</Callout>
			)}
		</>
	);
};

export default MatrixDeviceNotices;
