import type { MatrixDeviceList } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { Button, Callout, Icon, LinkButton, Stack, Text } from '@rocket.chat/fuselage';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { deviceName, ownVerificationDevices } from '../devices/ownVerificationDevices.js';
import EncryptionDialog from '../layout/EncryptionDialog.js';
import MatrixDevicePicker from '../verification/MatrixDevicePicker.js';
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
	const [helpFlow, setHelpFlow] = useState<string>();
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

	const renderRequest = (flowId: string, label: string) => {
		const help = helpFlow === flowId;
		const cancel = () => {
			if (!busy) void run({ type: 'cancel', flowId });
		};
		return (
			<EncryptionDialog
				key={flowId}
				title={t('Federation_Matrix_Access_browser')}
				onClose={cancel}
				cancel={
					<Button data-testid='matrix-verify-cancel' disabled={busy} onPress={cancel}>
						{t('Federation_Matrix_Access_cancel_request')}
					</Button>
				}
			>
				<Stack align='center' gap='x16'>
					<Stack direction='row' align='center' gap='x12'>
						<Icon name='desktop' size='x32' color='info' />
						<Icon name='arrow-right' size='x20' color='secondary-info' />
						<Icon name='desktop' size='x32' color='info' />
					</Stack>
					<Stack align='center' gap='x8'>
						<Text role='status' fontScale='h4'>
							{t('Federation_Matrix_Access_waiting')}
						</Text>
						<Text color='secondary-info'>{t('Federation_Matrix_Access_accept_on')}</Text>
						<Text fontScale='p2m' breakWords>
							{label}
						</Text>
					</Stack>
					<Text>
						<LinkButton aria-expanded={help} onPress={() => setHelpFlow(help ? undefined : flowId)}>
							{help ? t('Federation_Matrix_Access_hide_instructions') : t('Federation_Matrix_Access_missing_request')}
						</LinkButton>
					</Text>
				</Stack>
				{help && <Callout type='info'>{t('Federation_Matrix_Access_other_hint')}</Callout>}
			</EncryptionDialog>
		);
	};

	const renderUnableToApprove = (deviceId: string) => {
		return (
			<EncryptionDialog
				key='unable-to-approve'
				title={t('Federation_Matrix_Access_browser')}
				variant='warning'
				onClose={() => setAttempt(undefined)}
				cancel={<Button onPress={() => setAttempt(undefined)}>{t('Back')}</Button>}
				actions={
					<Button variant='primary' disabled={busy} onPress={onRecover ?? onHelp}>
						{onRecover ? t('Federation_Matrix_Access_key_instead') : t('Federation_Matrix_Access_help')}
					</Button>
				}
			>
				<Callout type='warning' data-testid='matrix-verify-missing-signing-peer'>
					{t('Federation_Matrix_Verify_missing_signing_peer', { deviceId })}
				</Callout>
			</EncryptionDialog>
		);
	};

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
			<EncryptionDialog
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
			</EncryptionDialog>
		);
	}
	if (state?.phase === 'done' || (state?.phase === 'waiting' && !flowId)) {
		return (
			<EncryptionDialog
				title={t('Federation_Matrix_Access_browser')}
				onClose={onClose}
				actions={
					<Button disabled={busy} onPress={refresh}>
						{t('Refresh')}
					</Button>
				}
			>
				<Text role='status'>{state.verified ? t('Federation_Matrix_Access_check') : t('Federation_Matrix_Verify_pending')}</Text>
			</EncryptionDialog>
		);
	}
	if (active && state && label && flowId) {
		if (state.phase === 'requested') return renderRequest(flowId, label);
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
				<EncryptionDialog
					title={t('Federation_Matrix_Access_mismatch')}
					variant='danger'
					onClose={onClose}
					cancel={<Button onPress={onClose}>{t('Federation_Matrix_Access_back_room')}</Button>}
				>
					<Callout type='danger' data-testid='matrix-verify-cancelled'>
						{t('Federation_Matrix_Access_not_verified')}
					</Callout>
					<Text>{t('Federation_Matrix_Access_review_devices')}</Text>
				</EncryptionDialog>
			);
		}
		const back = () => setAttempt(undefined);
		if (state.missingSelfSigning === 'peer' && sameDevice) return renderUnableToApprove(attempt.deviceId);
		if (state.expired && sameDevice) {
			return (
				<EncryptionDialog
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
				</EncryptionDialog>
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
