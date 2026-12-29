import type { RecoveryAction, RecoveryStatus } from './recoveryTasks.js';

export const actionLabels = {
	save: 'Message_recovery_view_password',
	enter: 'Enter_your_E2E_password',
	setup: 'Message_recovery_create_key',
	verify: 'Federation_Matrix_Access_verify',
	restore: 'Message_recovery_restore',
	request: 'Message_recovery_request',
	rotate: 'Federation_Matrix_Recovery_open',
	backup: 'Federation_Matrix_Logout_retry',
	review: 'Federation_Matrix_Devices',
} as const satisfies Record<RecoveryAction, string>;

export const recoveryHint = (action: RecoveryAction, status: RecoveryStatus) => {
	switch (action) {
		case 'save':
			return 'E2E_recovery_save_password';
		case 'enter':
			return 'E2E_recovery_enter_password';
		case 'setup':
			return 'Message_recovery_setup_hint';
		case 'verify':
			return 'Federation_Matrix_Recovery_approval_only';
		case 'restore':
			if (status && typeof status === 'object') {
				if (status.backupStale) return 'Federation_Matrix_Backup_stale';
				if (status.backupState?.restorePending) return 'Federation_Matrix_Restore_pending';
			}
			return 'Message_recovery_restore_hint';
		case 'request':
			return 'Message_recovery_request_hint';
		case 'rotate':
			return typeof status === 'object' && status.backupState?.rotation
				? 'Federation_Matrix_Logout_rotating'
				: 'Federation_Matrix_Recovery_key_not_saved';
		case 'backup':
			return 'Message_recovery_backup_hint';
		case 'review':
			if (status === 'local-keys-missing') return 'Federation_Matrix_Local_keys_missing';
			if (status === 'revoked') return 'Federation_Matrix_Device_revoked';
			if (status === 'identity-reset') return 'Federation_Matrix_Own_identity_reset';
			if (status?.identityChanges?.includes(status.userId)) return 'Federation_Matrix_Own_identity_changed';
			return status?.devices.some(({ status }) => status === 'active')
				? 'Federation_Matrix_Signing_device_missing'
				: 'Federation_Matrix_Recovery_unavailable';
	}
};
