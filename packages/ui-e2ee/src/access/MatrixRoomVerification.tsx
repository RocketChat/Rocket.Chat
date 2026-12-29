import type { MatrixDeviceList } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { Button, Callout, Text } from '@rocket.chat/fuselage';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { deviceName, ownVerificationDevices } from '../devices/ownVerificationDevices.js';
import MatrixRecoveryDialog from '../recovery/MatrixRecoveryDialog.js';
import MatrixDevicePicker from '../verification/MatrixDevicePicker.js';
import MatrixDeviceRequest from '../verification/MatrixDeviceRequest.js';
import MatrixUnableToApprove from '../verification/MatrixUnableToApprove.js';
import MatrixVerificationChallenge from '../verification/MatrixVerificationChallenge.js';
import { useMatrixVerification } from '../verification/useMatrixVerification.js';

type MatrixRoomVerificationProps = {
	list: MatrixDeviceList;
	approved: boolean;
	onClose: () => void;
	onRefresh: () => void;
	onHelp: () => void;
	onRecover?: () => void;
};

type Attempt = { flowId: string; fingerprint: string; deviceId: string };

const matchesAttempt = (attempt: Attempt | undefined, target: MatrixDeviceList['devices'][number] | undefined) =>
	!!attempt && !!target && attempt.deviceId === target.deviceId && attempt.fingerprint === target.fingerprint;

const MatrixRoomVerification = ({ list, approved, onClose, onRefresh, onHelp, onRecover }: MatrixRoomVerificationProps) => {
	const { t } = useTranslation();
	const { state, active, busy, error, run } = useMatrixVerification(list.userId, onRefresh);
	const [attempt, setAttempt] = useState<Attempt>();
	const devices = state ? ownVerificationDevices(list.devices, list.currentDeviceId, state.devices) : [];
	const target = devices.find(({ deviceId }) => deviceId === state?.deviceId);
	const flowId = state?.flowId;

	useEffect(() => {
		if (!approved || busy || error) return;
		if (state?.phase === 'idle' || (state?.phase === 'done' && state.verified)) onClose();
	}, [approved, busy, error, state, onClose]);

	// The SDK retains the last cancellation. Only explain outcomes the user saw start in this dialog.
	useEffect(() => {
		if (active && flowId && target && flowId !== attempt?.flowId) {
			setAttempt({ flowId, fingerprint: target.fingerprint, deviceId: target.deviceId });
		}
	}, [active, flowId, target, attempt]);

	const refresh = () => {
		onRefresh();
		void run({ type: 'poll' });
	};
	const request = (deviceId: string) => {
		setAttempt(undefined);
		void run({ type: 'request', deviceId });
	};
	const sameDevice = matchesAttempt(attempt, target);
	const failed = error === 'verification' || (active && (!target || (attempt && attempt.flowId === flowId && !sameDevice)));
	const label =
		target && `${deviceName(target.deviceId, target.displayName) ?? t('Federation_Matrix_Other_browser')} · …${target.deviceId.slice(-4)}`;

	if (failed) {
		return (
			<MatrixRecoveryDialog
				title={t('Federation_Matrix_Access_browser')}
				onClose={onClose}
				actions={
					<Button variant='primary' disabled={busy} onPress={refresh}>
						{t('Retry')}
					</Button>
				}
			>
				<Callout type='warning' data-testid='matrix-verify-error'>
					{t('Federation_Matrix_Access_request_failed')}
				</Callout>
			</MatrixRecoveryDialog>
		);
	}
	if (state?.phase === 'done' || (state?.phase === 'waiting' && !flowId)) {
		return (
			<MatrixRecoveryDialog
				title={t('Federation_Matrix_Access_browser')}
				onClose={onClose}
				actions={
					<Button disabled={busy} onPress={refresh}>
						{t('Refresh')}
					</Button>
				}
			>
				<Text role='status'>{state.verified ? t('Federation_Matrix_Access_check') : t('Federation_Matrix_Verify_pending')}</Text>
			</MatrixRecoveryDialog>
		);
	}
	if (active && state && label && flowId) {
		if (state.phase === 'requested') {
			return <MatrixDeviceRequest key={flowId} label={label} busy={busy} onCancel={() => run({ type: 'cancel', flowId })} />;
		}
		return (
			<MatrixVerificationChallenge
				key={flowId}
				peer={list.userId}
				state={state}
				own
				deviceLabel={label}
				failed={false}
				busy={busy}
				run={run}
				imageError={error === 'image'}
			/>
		);
	}
	if (state?.phase === 'cancelled' && attempt) {
		if (state.mismatched) {
			return (
				<MatrixRecoveryDialog
					title={t('Federation_Matrix_Access_mismatch')}
					variant='danger'
					onClose={onClose}
					cancel={<Button onPress={onClose}>{t('Federation_Matrix_Access_back_room')}</Button>}
				>
					<Callout type='danger' data-testid='matrix-verify-cancelled'>
						{t('Federation_Matrix_Access_not_verified')}
					</Callout>
					<Text>{t('Federation_Matrix_Access_review_devices')}</Text>
				</MatrixRecoveryDialog>
			);
		}
		const back = () => setAttempt(undefined);
		if (state.missingSelfSigning === 'peer' && sameDevice) {
			return <MatrixUnableToApprove deviceId={attempt.deviceId} busy={busy} onBack={back} onHelp={onHelp} onRecover={onRecover} />;
		}
		if (state.expired && sameDevice) {
			return (
				<MatrixRecoveryDialog
					title={t('Federation_Matrix_Access_expired')}
					variant='warning'
					onClose={back}
					cancel={<Button onPress={back}>{t('Back')}</Button>}
					actions={
						<Button variant='primary' disabled={busy} data-testid='matrix-verify-resend' onPress={() => request(attempt.deviceId)}>
							{t('Federation_Matrix_Access_resend')}
						</Button>
					}
				>
					<Text>{t('Federation_Matrix_Access_timeout')}</Text>
					<Text breakWords>{t('Federation_Matrix_Access_retry_hint', { device: label })}</Text>
				</MatrixRecoveryDialog>
			);
		}
	}
	return (
		<MatrixDevicePicker
			devices={devices}
			busy={busy || !state}
			onRequest={request}
			onRefresh={refresh}
			onClose={onClose}
			onHelp={onHelp}
			onRecover={onRecover}
		/>
	);
};

export default MatrixRoomVerification;
