import type { MatrixDeviceList } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { FieldGroup, IconButton, Stack, Text } from '@rocket.chat/fuselage';
import { useLocationHash } from '@rocket.chat/ui-contexts';
import { onlineManager } from '@tanstack/react-query';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

import MatrixRecoveryKey from '../recovery/MatrixRecoveryKey.js';
import MatrixRecoveryReview, { type MatrixRecoveryStep } from '../recovery/MatrixRecoveryReview.js';
import RecoveryControls from '../recovery/RecoveryControls.js';
import MatrixVerificationPanel from '../verification/MatrixVerificationPanel.js';
import MatrixAccessNotices from './MatrixAccessNotices.js';
import MatrixDeviceNotices from './MatrixDeviceNotices.js';
import MatrixDeviceRow from './MatrixDeviceRow.js';
import MatrixSigningStatus from './MatrixSigningStatus.js';
import { useMatrixDevices, type MatrixDeviceStatus } from './useMatrixDevices.js';

const subscribeOnline = (update: () => void) => onlineManager.subscribe(update);
const isOnline = () => onlineManager.isOnline();

const deviceAccess = (list?: MatrixDeviceList) => {
	const current = list?.devices.find(({ deviceId }) => deviceId === list.currentDeviceId);
	const primary = list?.devices.find(({ deviceId }) => deviceId === list.primaryDeviceId);
	const ownChanged = list?.identityChanges?.includes(list.userId);
	const active = current?.status === 'active' && !ownChanged;
	const canSign = active && (list?.canSign ?? current === primary);
	const sibling = list?.devices.find((device) => device !== current && device.status === 'active');
	const lastPossibleSigner =
		active &&
		!canSign &&
		list?.recoveryEnabled === false &&
		sibling &&
		!list.devices.some((device) => device !== current && device !== sibling && device.status === 'active')
			? sibling
			: undefined;

	return { current, primary, ownChanged, active, canSign, hasSibling: Boolean(sibling), lastPossibleSigner };
};

const getCapabilities = (list: MatrixDeviceList | undefined, offline?: boolean) => {
	const access = deviceAccess(list);
	const { active, current, canSign, hasSibling, ownChanged } = access;
	const recoveryEnabled = list?.recoveryEnabled;
	const canBackUp = Boolean(active && recoveryEnabled && list.hasBackupKey && !list.backupStale);
	const needsSecrets = !canSign || (recoveryEnabled && !canBackUp);
	return {
		...access,
		active: active && !offline,
		canSign: canSign && !offline,
		missingSigner: !access.primary && !active,
		canSetup: canSign && recoveryEnabled === false && !offline,
		canRecover: Boolean(current && recoveryEnabled && needsSecrets),
		canRequest: active && needsSecrets && !offline && hasSibling && !list?.signingTransferPending,
		canProvide: canSign && (!recoveryEnabled || canBackUp) && !offline,
		canBackUp: canBackUp && !offline,
		canReset: Boolean(current && !offline && !ownChanged),
	};
};

const useRecoveryReview = (state: MatrixDeviceStatus) => {
	const hash = useLocationHash();
	const [step, onStep] = useState<MatrixRecoveryStep>();
	useEffect(() => {
		if (hash === '#matrix-restore') onStep('restore');
		if (hash === '#matrix-rotate') onStep('rotate');
	}, [hash]);
	const { list, notice, offline } = typeof state === 'string' ? {} : state;
	const capabilities = getCapabilities(list, offline);
	const { active, canBackUp, canSign, canReset, ownChanged } = capabilities;
	const rotation = !ownChanged && list?.backupState?.rotation;
	const rotationVersion = list?.backupState?.rotationVersion;
	const canManageBackup = canBackUp && !rotation;
	const canRotate = canManageBackup && canSign;
	const canRecover = capabilities.canRecover && !rotation;
	const canRequest = Boolean(capabilities.canRequest && !rotation);
	const canRestore = canManageBackup || canRecover;
	if (step && state !== 'loading' && ((step !== 'restore' && step !== 'rotate') || list || typeof state === 'string')) {
		const allowed = {
			restore: canRestore,
			recovering: canRecover && (notice === 'recovery-error' || notice === 'key-rejected'),
			rotate: canRotate,
			reset: canReset,
		};
		if (!allowed[step]) onStep(undefined);
	}
	return {
		step,
		onStep,
		capabilities,
		rotation,
		rotationVersion,
		canManageBackup,
		canRotate,
		canRecover,
		canRequest,
		canRestore,
		showRotationHint: canRotate && notice !== 'saved' && notice !== 'rotated' && !(typeof notice === 'object' && 'cancelled' in notice),
		showApproved: active && canRecover && !canBackUp,
	};
};

export type RecoveryProps = {
	actions: ReturnType<typeof useMatrixDevices>;
	review: ReturnType<typeof useRecoveryReview>;
	inventory: Exclude<MatrixDeviceStatus, string>;
	reviewing: boolean;
	onToggle: () => void;
};

const MatrixDevices = () => {
	const { t } = useTranslation();
	const actions = useMatrixDevices();
	const [reviewing, setReviewing] = useState(false);
	const { state: snapshot, busy, refresh, approve, revoke, provide, saved, commitRotation, cancelRotation, onVerified } = actions;
	const online = useSyncExternalStore(subscribeOnline, isOnline);
	const state = !online && typeof snapshot === 'object' && !snapshot.offline ? { ...snapshot, offline: true } : snapshot;
	const displaying = typeof state === 'object' && 'recoveryKey' in state;
	const review = useRecoveryReview(displaying ? 'loading' : state);
	const { step, onStep, capabilities, canManageBackup, canRecover, canRequest } = review;

	if (displaying) {
		const { version } = state;
		return (
			<MatrixRecoveryKey
				recoveryKey={state.recoveryKey}
				offline={state.offline}
				onDismiss={() => {
					setReviewing(true);
					refresh();
				}}
				onSaved={saved}
				replacement={version ? { commit: () => commitRotation(version), cancel: () => cancelRotation(version) } : undefined}
			/>
		);
	}

	const { list, requests, offline } = typeof state === 'string' ? {} : state;
	const { current, primary, active, canSign, missingSigner, hasSibling, lastPossibleSigner, canProvide } = capabilities;
	const devices =
		list && current && list.devices[0] !== current ? [current, ...list.devices.filter((device) => device !== current)] : list?.devices;

	return (
		<Stack gap='x12' role='group' data-testid='matrix-devices' aria-label={t('Federation_Matrix_Devices')} aria-busy={busy}>
			<Stack direction='row' align='center' justify='space-between' gap='x8'>
				<Text color='secondary-info'>{t('Federation_Matrix_Devices_description')}</Text>
				<IconButton icon='refresh' aria-label={t('Federation_Matrix_Refresh_devices')} disabled={busy} onPress={refresh} />
			</Stack>
			<MatrixDeviceNotices state={state} hideNotice={step === 'recovering'} />
			{list && <MatrixAccessNotices list={list} offline={offline} missingSigner={missingSigner} pending={current?.status === 'pending'} />}
			{list && active && !canSign && <MatrixSigningStatus list={list} busy={busy} onRetry={canRequest ? actions.request : undefined} />}
			{list && current && devices && (
				<FieldGroup id='matrix-verify'>
					<MatrixVerificationPanel
						userId={list.userId}
						devices={devices}
						currentDeviceId={current.deviceId}
						identityChanges={list.identityChanges}
						offline={offline}
						onVerified={onVerified}
					>
						{({ verify, busy: verificationBusy }) =>
							devices.map((device) => (
								<MatrixDeviceRow
									key={`${device.deviceId}:${device.fingerprint}:${device.status}`}
									device={device}
									currentDeviceId={list.currentDeviceId}
									recoveryEnabled={list.recoveryEnabled}
									signing={device === primary}
									lastPossibleSigner={device === lastPossibleSigner}
									onVerify={device === current && (current.status !== 'pending' || !hasSibling) ? undefined : verify}
									verificationBusy={verificationBusy || busy}
									onRename={active ? actions.rename : undefined}
									onApprove={canSign && device.status === 'pending' ? approve : undefined}
									onProvide={
										canProvide && device !== current && device.status === 'active' && requests?.includes(device.deviceId)
											? provide
											: undefined
									}
									onRevoke={active && device !== current ? revoke : undefined}
									onReset={
										device === current && capabilities.canSetup && capabilities.canReset && !reviewing ? () => onStep('reset') : undefined
									}
								/>
							))
						}
					</MatrixVerificationPanel>
				</FieldGroup>
			)}
			{typeof state !== 'string' && list && (
				<RecoveryControls
					actions={actions}
					review={review}
					inventory={state}
					reviewing={reviewing}
					onToggle={() => setReviewing(!reviewing)}
				/>
			)}
			{step && list && (
				<MatrixRecoveryReview
					step={step}
					onStep={onStep}
					state={state}
					actions={actions}
					canManageBackup={canManageBackup}
					canRecover={canRecover}
					canRequest={canRequest}
					canReset={!reviewing && capabilities.canReset}
					onManage={
						!reviewing && canManageBackup
							? () => {
									onStep(undefined);
									setReviewing(true);
								}
							: undefined
					}
				/>
			)}
		</Stack>
	);
};

export default MatrixDevices;
