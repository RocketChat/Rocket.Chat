import { Button, ProgressBar, Text } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import MatrixRecoveryDialog from '../account/security/MatrixRecoveryDialog';
import RecoveryTaskRow from './layout/RecoveryTaskRow';
import { actionLabels, recoveryHint } from './recoveryLabels';
import { isNativeAction, type RecoveryAction, type RecoveryStatus } from './recoveryTasks';

export type RecoveryChecklistProps = {
	tasks: RecoveryAction[];
	nativeReady: boolean;
	matrixProgress?: 'complete' | 'pending' | 'checking';
	status: RecoveryStatus;
	onSelect: (action: RecoveryAction) => void;
	onClose: () => void;
};

const RecoveryChecklist = ({ tasks, nativeReady, matrixProgress, status, onSelect, onClose }: RecoveryChecklistProps) => {
	const { t } = useTranslation();
	const hasTasks = tasks.length > 0;
	const waiting = matrixProgress === 'pending' || matrixProgress === 'checking';
	const backup = matrixProgress === 'pending' && typeof status === 'object' && status.backupState;
	const nativeTitle = t('Message_recovery_native_encryption');
	const matrixTitle = t('Message_recovery_matrix_encryption');
	return (
		<MatrixRecoveryDialog
			title={hasTasks || waiting ? t('Message_recovery_encryption_setup') : t('Message_recovery_finished')}
			onClose={onClose}
			cancel={
				<Button variant={hasTasks ? 'secondary' : 'primary'} onPress={onClose}>
					{hasTasks ? t('Message_recovery_later') : t('Back_to_chat')}
				</Button>
			}
		>
			{hasTasks && <Text role='status'>{t('Message_recovery_steps_remaining', { count: tasks.length })}</Text>}
			{nativeReady && (
				<RecoveryTaskRow state='complete' title={nativeTitle} hint={t('Message_recovery_native_unlocked')}>
					<Text color='status-font-on-success'>{t('Completed')}</Text>
				</RecoveryTaskRow>
			)}
			{matrixProgress === 'complete' && (
				<RecoveryTaskRow state='complete' title={matrixTitle} hint={t('Federation_Matrix_Backup_complete')}>
					<Text color='status-font-on-success'>{t('Completed')}</Text>
				</RecoveryTaskRow>
			)}
			{waiting && (
				<RecoveryTaskRow
					state='waiting'
					title={matrixTitle}
					hint={backup ? t('Federation_Matrix_Backup_pending') : t('Message_recovery_checking')}
				>
					<Text role='status'>{t('In_progress')}</Text>
				</RecoveryTaskRow>
			)}
			{backup && backup.total > 0 && (
				<ProgressBar aria-label={t('Federation_Matrix_Backup_progress')} percentage={(100 * backup.backedUp) / backup.total} />
			)}
			{tasks.map((action) => (
				<RecoveryTaskRow
					key={action}
					state='action'
					title={isNativeAction(action) ? nativeTitle : matrixTitle}
					hint={t(recoveryHint(action, status))}
				>
					<Button size='small' variant={tasks[0] === action ? 'primary' : 'secondary'} onPress={() => onSelect(action)}>
						{t(actionLabels[action])}
					</Button>
				</RecoveryTaskRow>
			))}
			{tasks.length === 2 && <Text color='secondary-info'>{t('Message_recovery_separate')}</Text>}
		</MatrixRecoveryDialog>
	);
};

export default RecoveryChecklist;
