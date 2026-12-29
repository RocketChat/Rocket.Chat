import { Button, ButtonGroup, Text } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import type { RecoveryProps } from '../devices/MatrixDevices.js';
import RecoverySummary from './RecoverySummary.js';

const RecoveryControls = (props: RecoveryProps) => {
	const { t } = useTranslation();
	const summary = <RecoverySummary {...props} />;
	if (!props.reviewing) return summary;

	const { list, offline } = props.inventory;
	const { setup, backup, resumeRotation, commitRotation, cancelRotation } = props.actions;
	const { rotation, rotationVersion, canManageBackup, canRotate, canRestore, showRotationHint, onStep } = props.review;
	const { canSetup, canReset } = props.review.capabilities;

	return (
		<>
			{summary}
			{rotation && rotationVersion && (
				<ButtonGroup wrap>
					{!list?.backupStale && (
						<Button
							disabled={offline}
							data-testid='matrix-resume-rotation'
							onPress={() => (rotation === 'committing' ? commitRotation(rotationVersion) : resumeRotation(rotationVersion))}
						>
							{t('Federation_Matrix_Resume_rotation')}
						</Button>
					)}
					<Button disabled={offline} data-testid='matrix-cancel-rotation' onPress={() => cancelRotation(rotationVersion)}>
						{t('Federation_Matrix_Cancel_rotation')}
					</Button>
				</ButtonGroup>
			)}
			{canSetup && <Text>{t('Federation_Matrix_Recovery_description')}</Text>}
			{showRotationHint && <Text>{t('Federation_Matrix_Recovery_key_not_saved')}</Text>}
			<ButtonGroup wrap>
				{canSetup && <Button onPress={setup}>{t('Federation_Matrix_Setup_recovery')}</Button>}
				{canManageBackup && <Button onPress={backup}>{t('Federation_Matrix_Backup_keys')}</Button>}
				{canRestore && (
					<Button disabled={offline} onPress={() => onStep('restore')}>
						{t('Federation_Matrix_Restore_history')}
					</Button>
				)}
				{canRotate && (
					<Button data-testid='matrix-rotate-recovery' onPress={() => onStep('rotate')}>
						{t('Federation_Matrix_Rotate_recovery')}
					</Button>
				)}
				{canReset && (
					<Button variant='secondary-danger' data-testid='matrix-reset-identity' onPress={() => onStep('reset')}>
						{t('Federation_Matrix_Reset_identity')}
					</Button>
				)}
			</ButtonGroup>
		</>
	);
};

export default RecoveryControls;
