import { watchMatrixUse } from '@rocket.chat/e2ee-matrix/MatrixUse';
import { Button, Divider, Icon, Stack, Text } from '@rocket.chat/fuselage';
import { useCallback, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

import type { RecoveryProps } from '../devices/MatrixDevices.js';
import EncryptionNotices from '../layout/EncryptionNotices.js';
import RecoveryRow from '../layout/RecoveryRow.js';
import { backupNotices } from './backupNotices.js';
import { hasUnconfirmedKey, matrixKeyDevice } from './matrixKeyConfirmation.js';
import { isBackupComplete } from './recoveryTasks.js';

const needsReview = ({ review, inventory }: RecoveryProps) => {
	const { offline, pollFailed, notice, list } = inventory;
	const failed = typeof notice === 'string' && (notice.endsWith('-error') || notice === 'key-rejected' || notice === 'rotation-changed');
	return (
		failed ||
		offline ||
		pollFailed ||
		review.capabilities.ownChanged ||
		review.rotation ||
		list?.backupStale ||
		list?.backupState?.retryAt !== undefined
	);
};

const RecoverySummary = (props: RecoveryProps) => {
	const { actions, review, inventory, reviewing, onToggle } = props;
	const { t } = useTranslation();
	const { list, notice, offline } = inventory;
	const device = list?.recoveryEnabled ? matrixKeyDevice(list) : undefined;
	const unconfirmed = useSyncExternalStore(
		useCallback((update: () => void) => (device ? watchMatrixUse(`rc-matrix:${device}`, update) : () => undefined), [device]),
		() => Boolean(device && hasUnconfirmedKey(device)),
	);
	if (!list) return null;
	const { canSetup, canBackUp, ownChanged } = review.capabilities;
	const backup = canBackUp && list.backupState;
	const available = !offline && !ownChanged && !review.rotation && !list.backupStale;
	const replaceKey = unconfirmed && review.canRotate;
	const reviewRequired = replaceKey || needsReview(props);
	const confirmed =
		!reviewRequired &&
		!unconfirmed &&
		!inventory.check &&
		!list.notificationPending &&
		list.offlineDelivery === 'ready' &&
		isBackupComplete(list);
	const warning = (canSetup && !reviewRequired) || replaceKey;
	const progress = backup && (
		<EncryptionNotices notices={[backupNotices({ state: backup, failed: notice === 'backup-error', compact: !reviewing, confirmed }, t)]} />
	);

	const renderStatus = () => {
		if (canSetup && !reviewRequired) {
			return (
				<>
					<Text fontScale='p2m' color='status-font-on-warning' data-testid='matrix-recovery-not-set-up'>
						{t('Federation_Matrix_Recovery_not_set_up')}
					</Text>
					<Text fontScale='c1' color='secondary-info'>
						{t('Federation_Matrix_Recovery_loss')}
					</Text>
				</>
			);
		}
		if (replaceKey) {
			return (
				<Text fontScale='c1' color='status-font-on-warning'>
					{t('Federation_Matrix_Recovery_key_unconfirmed')}
				</Text>
			);
		}
		if (progress && !reviewing) return progress;
		if (!available) return null;
		if (list.recoveryEnabled === undefined || (canBackUp && !backup)) {
			return (
				<Text fontScale='c1' color='secondary-info'>
					{t('E2E_room_recovery_unknown')}
				</Text>
			);
		}
		return (
			<Text fontScale='c1' color='secondary-info'>
				{list.recoveryEnabled ? t('Federation_Matrix_Backup_on') : t('Federation_Matrix_Backup_off')}
			</Text>
		);
	};

	const renderAction = () => {
		if (reviewing)
			return (
				<Button size='small' aria-expanded onPress={onToggle}>
					{t('Hide')}
				</Button>
			);
		if (!reviewRequired) {
			if (canSetup) {
				return (
					<Button size='small' variant='primary' aria-haspopup='dialog' onPress={actions.setup}>
						{t('Federation_Matrix_Setup_recovery')}
					</Button>
				);
			}
			if (review.canRecover || (review.canRestore && list.backupState?.restorePending)) {
				return (
					<Button size='small' aria-haspopup='dialog' onPress={() => review.onStep('restore')}>
						{t('Federation_Matrix_Restore')}
					</Button>
				);
			}
			if (review.canManageBackup && (!backup || backup.pending || backup.total === backup.backedUp)) {
				return (
					<Button size='small' aria-expanded={false} onPress={onToggle}>
						{t('Manage')}
					</Button>
				);
			}
		}
		const hasDetails = review.capabilities.canReset || review.canRestore || review.rotation;
		return (
			<Button size='small' disabled={!hasDetails} aria-expanded={false} onPress={onToggle}>
				{t('Review')}
			</Button>
		);
	};

	return (
		<>
			<Divider flush />
			<Stack id='matrix-restore' direction='row' align='center' gap='x12' role='group' aria-label={t('Federation_Matrix_Message_recovery')}>
				<Icon name={warning ? 'warning' : 'cloud'} size='x24' color={warning ? 'status-font-on-warning' : 'secondary-info'} />
				<RecoveryRow id='matrix-rotate' action={renderAction()}>
					<Text fontScale='p2m'>{t('Federation_Matrix_Message_recovery')}</Text>
					{renderStatus()}
				</RecoveryRow>
			</Stack>
			{!reviewing && notice === 'setup-error' && review.canRotate && <Text>{t('Federation_Matrix_Review_replacement')}</Text>}
			{review.showApproved && <Text>{t('Federation_Matrix_Recovery_approved')}</Text>}
			{reviewing && progress}
		</>
	);
};

export default RecoverySummary;
