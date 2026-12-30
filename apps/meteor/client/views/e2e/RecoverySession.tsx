import { Banner, Button, Icon, Stack, Text } from '@rocket.chat/fuselage';
import { useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { hasUnconfirmedKey } from '@rocket.chat/ui-e2ee/recovery/matrixKeyConfirmation';
import RecoveryChecklist from '@rocket.chat/ui-e2ee/recovery/RecoveryChecklist';
import { recoveryHint } from '@rocket.chat/ui-e2ee/recovery/recoveryLabels';
import {
	isBackupComplete,
	isNativeAction,
	recoveryTasks,
	type RecoveryAction,
	type RecoveryStatus,
} from '@rocket.chat/ui-e2ee/recovery/recoveryTasks';
import { useMatrixRecoveryStatus } from '@rocket.chat/ui-e2ee/recovery/useMatrixRecoveryStatus';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useE2EEState } from '../room/hooks/useE2EEState';

const NativeRecoveryStep = lazy(() => import('./NativeRecoveryStep'));
const MatrixRecoveryStep = lazy(() => import('@rocket.chat/ui-e2ee/recovery/MatrixRecoveryStep'));

export type RecoverySessionProps = { native: boolean; matrix: boolean; device: string | null };

const backupInProgress = (status: RecoveryStatus) =>
	typeof status === 'object' &&
	status.recoveryEnabled &&
	status.hasBackupKey &&
	status.backupVersion &&
	status.backupState?.pending &&
	status.devices.some(({ deviceId, status: state }) => deviceId === status.currentDeviceId && state === 'active');

const getBackupProgress = (checking: boolean, complete: boolean, tasks: RecoveryAction[], status: RecoveryStatus) => {
	if (checking) return 'checking';
	if (complete) return 'complete';
	if (tasks.every(isNativeAction) && backupInProgress(status)) return 'pending';
};

const RecoverySession = ({ native, matrix, device }: RecoverySessionProps) => {
	const { t } = useTranslation();
	const notify = useToastMessageDispatch();
	const state = useE2EEState();
	const { status, offline, refresh } = useMatrixRecoveryStatus(matrix, device);
	const [step, setStep] = useState<'list' | 'summary' | RecoveryAction>();
	const [awaitingBackup, setAwaitingBackup] = useState(false);
	const [confirmed, setConfirmed] = useState<RecoveryStatus>();
	const unconfirmed = Boolean(matrix && device && hasUnconfirmedKey(device));
	const available = offline ? undefined : status;
	// Never repeat an action from the inventory that offered it while the confirmation refresh is in flight.
	if (confirmed && confirmed !== status) setConfirmed(undefined);
	const checking = confirmed !== undefined && confirmed === available && !unconfirmed;
	const tasks = recoveryTasks(native ? state : 'DISABLED', checking ? undefined : available, unconfirmed);
	const showList = step === 'list' || step === 'summary';
	const nativeReady = native && state === 'READY';
	const matrixReady = (showList || awaitingBackup) && !unconfirmed && isBackupComplete(available);
	const complete = awaitingBackup && matrixReady;

	useEffect(() => {
		if (!complete) return;
		setAwaitingBackup(false);
		notify({ type: 'success', message: t('Federation_Matrix_Backup_complete') });
	}, [complete, notify, t]);

	const close = () => setStep(undefined);
	const finish = (action: RecoveryAction) => {
		if (!isNativeAction(action)) {
			if (tasks.includes(action)) setConfirmed(available);
			if (action === 'setup') setAwaitingBackup(true);
			refresh();
		}
		setStep(action === 'setup' || (native && available) ? 'summary' : undefined);
	};

	if (showList) {
		const matrixProgress = getBackupProgress(checking, matrixReady, tasks, available);
		// Losing a provider must not turn a partial checklist into a success screen.
		if (!tasks.length && (step === 'list' || (native && !nativeReady) || (matrix && !matrixProgress))) {
			close();
			return null;
		}
		return (
			<RecoveryChecklist
				tasks={tasks}
				nativeReady={nativeReady}
				matrixProgress={matrixProgress}
				status={available}
				onSelect={setStep}
				onClose={close}
			/>
		);
	}

	if (step) {
		if (isNativeAction(step) && !tasks.includes(step)) {
			close();
			return null;
		}
		return (
			<Suspense fallback={null}>
				{isNativeAction(step) ? (
					<NativeRecoveryStep action={step} onClose={close} onDone={() => finish(step)} />
				) : (
					<MatrixRecoveryStep action={step} onClose={close} onDone={() => finish(step)} />
				)}
			</Suspense>
		);
	}

	const [first] = tasks;
	if (!first) return null;
	const urgent = tasks.find((action) => action === 'review' || action === 'rotate' || action === 'backup');
	return (
		<Banner data-testid='message-recovery-banner' variant={urgent ? 'warning' : 'info'} icon={<Icon name='key' size='x20' />}>
			<Stack direction='row' align='center' gap='x24' wrap>
				<Stack grow>
					<Text fontScale='p2b'>{t('Message_recovery_banner')}</Text>
					<Text>{t('Message_recovery_steps_remaining', { count: tasks.length })}</Text>
					{urgent && <Text>{t(recoveryHint(urgent, available))}</Text>}
				</Stack>
				<Button size='small' variant='primary' aria-haspopup='dialog' onPress={() => setStep('list')}>
					{t('Message_recovery_finish_setup')}
				</Button>
			</Stack>
		</Banner>
	);
};

export default RecoverySession;
