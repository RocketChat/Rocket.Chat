import type { MatrixDeviceList } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { Button, Text } from '@rocket.chat/fuselage';
import { useRouter, type LocationPathname } from '@rocket.chat/ui-contexts';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { useDeviceNotices } from '../devices/deviceNotices.js';
import { useMatrixDevices } from '../devices/useMatrixDevices.js';
import EncryptionNotices from '../layout/EncryptionNotices.js';
import { backupNotices } from './backupNotices.js';
import { hasUnconfirmedKey, matrixKeyDevice } from './matrixKeyConfirmation.js';
import MatrixRecoveryDialog from './MatrixRecoveryDialog.js';
import MatrixRecoveryKey from './MatrixRecoveryKey.js';
import MatrixRecoveryReview from './MatrixRecoveryReview.js';
import { recoveryHint } from './recoveryLabels.js';
import { isBackupComplete, matrixTask, type MatrixRecoveryAction } from './recoveryTasks.js';

// The account routes are declared by the application, so this one does not exist in this package.
declare module '@rocket.chat/ui-contexts' {
	interface IRouterPaths {
		security: {
			pathname: '/account/security';
			pattern: '/account/security';
		};
	}
}

export type MatrixRecoveryStepProps = {
	action: MatrixRecoveryAction;
	onClose: () => void;
	onDone: () => void;
	onFindKey?: () => void;
};

const panels: Partial<Record<MatrixRecoveryAction, string>> = { review: 'devices', verify: 'verify', rotate: 'rotate' };

const restoreChoices = (
	list: MatrixDeviceList,
	current: MatrixDeviceList['devices'][number],
	offline?: boolean,
	onFindKey?: () => void,
) => {
	const sibling = !offline && list.devices.some(({ deviceId, status }) => deviceId !== list.currentDeviceId && status === 'active');
	const signer = list.canSign ?? list.primaryDeviceId === list.currentDeviceId;
	const needsKey = current.status === 'pending' || !signer || !list.hasBackupKey || list.backupStale;
	return {
		canManageBackup: !needsKey && !offline,
		canRecover: needsKey,
		canRequest: sibling && current.status === 'active' && needsKey,
		canVerify: sibling && current.status === 'pending',
		onFindKey: current.status === 'pending' ? onFindKey : undefined,
	};
};

const useRecoveryAction = ({ action, onClose, onDone, onFindKey }: MatrixRecoveryStepProps) => {
	const router = useRouter();
	const panel = panels[action];
	const actions = useMatrixDevices({ enabled: !panel, onSaved: onDone });
	const { state, setup, backup, request, busy } = actions;
	const { list, notice, offline, check } = typeof state === 'object' && !('recoveryKey' in state) ? state : {};
	const current = list?.devices.find(({ deviceId }) => deviceId === list.currentDeviceId);
	const unconfirmed = list && hasUnconfirmedKey(matrixKeyDevice(list));
	const task = matrixTask(list, unconfirmed);
	const checking = busy || (check === 'gossip' && current?.status === 'active');
	const started = useRef(false);
	const finished = useRef(false);

	useEffect(() => {
		if (finished.current) return;
		if (panel) {
			finished.current = true;
			onClose();
			router.navigate(`${router.buildRoutePath({ name: 'security' })}#matrix-${panel}` as LocationPathname);
			return;
		}
		if (!list || checking || offline || list.backupState?.rotation) return;

		// The banner can be older than the device inventory. Never repeat a setup or a request on a refresh.
		if (!started.current && task === action) {
			started.current = true;
			if (action === 'setup') void setup();
			if (action === 'backup') void backup();
			if (action === 'request') void request();
			return;
		}
		if (action === 'setup') return;
		const received = typeof notice === 'number' || notice === 'received';
		if (!received && !(action === 'backup' && isBackupComplete(list))) return;
		finished.current = true;
		if (task) onClose();
		else onDone();
	}, [action, backup, checking, list, notice, offline, onClose, onDone, panel, request, router, setup, task]);

	const ready = !checking && !offline;
	const progress = action === 'backup' && !offline && (!task || task === 'backup') && list?.backupState;
	const restore =
		action === 'restore' && task === action && list && current && !list.backupState?.rotation && notice !== 'requested'
			? restoreChoices(list, current, offline, onFindKey)
			: undefined;
	return { panel, actions, task, list, checking, notice, offline, ready, progress, restore };
};

const MatrixRecoveryStep = (props: MatrixRecoveryStepProps) => {
	const { t } = useTranslation();
	const { action, onClose } = props;
	const { panel, actions, task, list, checking, notice, offline, ready, progress, restore } = useRecoveryAction(props);
	const { state, saved, refresh, request, backup } = actions;
	const notices = useDeviceNotices(state);
	if (panel) return null;
	if (typeof state === 'object' && 'recoveryKey' in state) {
		return <MatrixRecoveryKey recoveryKey={state.recoveryKey} offline={state.offline} onDismiss={onClose} onSaved={saved} />;
	}

	if (restore) {
		const failed = notice === 'recovery-error' || notice === 'key-rejected' || notice === 'restore-error';
		return (
			<MatrixRecoveryReview step={failed ? 'recovering' : 'restore'} state={state} actions={actions} onDismiss={onClose} {...restore} />
		);
	}

	const retryBackup = ready && action === 'backup' && task === action;
	const retryRequest = ready && action === 'request' && task === action && notice === 'recovery-error';
	const review = ready && task !== action;
	return (
		<MatrixRecoveryDialog
			title={t('Federation_Matrix_Recovery_open')}
			onClose={onClose}
			actions={
				<>
					{offline && <Button onPress={refresh}>{t('Federation_Matrix_Refresh_devices')}</Button>}
					{retryBackup && <Button onPress={backup}>{t('Federation_Matrix_Backup_keys')}</Button>}
					{retryRequest && <Button onPress={request}>{t('Federation_Matrix_Request_secrets')}</Button>}
					{review && (
						<Button is='a' href='/account/security#matrix-devices' onPress={onClose}>
							{t('Federation_Matrix_Devices')}
						</Button>
					)}
				</>
			}
		>
			{checking && <Text>{t('Loading')}</Text>}
			<EncryptionNotices notices={notices} />
			{review && task && <Text>{t(recoveryHint(task, list))}</Text>}
			{progress && <EncryptionNotices notices={[backupNotices({ state: progress, failed: notice === 'backup-error' }, t)]} />}
		</MatrixRecoveryDialog>
	);
};

export default MatrixRecoveryStep;
