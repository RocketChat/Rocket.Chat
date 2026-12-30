import { Button, Icon, ProgressBar, Text } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import EncryptionDialog from '../layout/EncryptionDialog.js';
import RecoveryRow from '../layout/RecoveryRow.js';
import { actionLabels, recoveryHint } from './recoveryLabels.js';
import { isNativeAction, type RecoveryAction, type RecoveryStatus } from './recoveryTasks.js';

export type RecoveryChecklistProps = {
	tasks: RecoveryAction[];
	nativeReady: boolean;
	matrixProgress?: 'complete' | 'pending' | 'checking';
	status: RecoveryStatus;
	onSelect: (action: RecoveryAction) => void;
	onClose: () => void;
};

const icons = {
	complete: <Icon name='circle-check' size='x20' color='status-font-on-success' />,
	waiting: <Icon name='clock' size='x20' color='secondary-info' />,
	action: <Icon name='circle-exclamation' size='x20' color='status-font-on-warning' />,
};

const RecoveryChecklist = ({ tasks, nativeReady, matrixProgress, status, onSelect, onClose }: RecoveryChecklistProps) => {
	const { t } = useTranslation();
	const hasTasks = tasks.length > 0;
	const waiting = matrixProgress === 'pending' || matrixProgress === 'checking';
	const backup = matrixProgress === 'pending' && typeof status === 'object' && status.backupState;
	const nativeTitle = t('Message_recovery_native_encryption');
	const matrixTitle = t('Message_recovery_matrix_encryption');
	return (
		<EncryptionDialog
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
				<RecoveryRow
					icon={icons.complete}
					title={nativeTitle}
					hint={t('Message_recovery_native_unlocked')}
					action={<Text color='status-font-on-success'>{t('Completed')}</Text>}
				/>
			)}
			{matrixProgress === 'complete' && (
				<RecoveryRow
					icon={icons.complete}
					title={matrixTitle}
					hint={t('Federation_Matrix_Backup_complete')}
					action={<Text color='status-font-on-success'>{t('Completed')}</Text>}
				/>
			)}
			{waiting && (
				<RecoveryRow
					icon={icons.waiting}
					title={matrixTitle}
					hint={backup ? t('Federation_Matrix_Backup_pending') : t('Message_recovery_checking')}
					action={<Text role='status'>{t('In_progress')}</Text>}
				/>
			)}
			{backup && backup.total > 0 && (
				<ProgressBar aria-label={t('Federation_Matrix_Backup_progress')} percentage={(100 * backup.backedUp) / backup.total} />
			)}
			{tasks.map((action) => (
				<RecoveryRow
					key={action}
					icon={icons.action}
					title={isNativeAction(action) ? nativeTitle : matrixTitle}
					hint={t(recoveryHint(action, status))}
					action={
						<Button size='small' variant={tasks[0] === action ? 'primary' : 'secondary'} onPress={() => onSelect(action)}>
							{t(actionLabels[action])}
						</Button>
					}
				/>
			))}
			{tasks.length === 2 && <Text color='secondary-info'>{t('Message_recovery_separate')}</Text>}
		</EncryptionDialog>
	);
};

export default RecoveryChecklist;
