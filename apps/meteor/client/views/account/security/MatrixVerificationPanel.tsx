import { Button, ButtonGroup, Callout, CodeSnippet, Field, Stack, Text } from '@rocket.chat/fuselage';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import type { MatrixDeviceList } from '../../../lib/e2ee/matrix/MatrixClient';
import MatrixVerificationChallenge from './MatrixVerificationChallenge';
import MatrixVerificationTarget from './MatrixVerificationTarget';
import { ownVerificationDevices } from './ownVerificationDevices';
import { useMatrixVerification } from './useMatrixVerification';

const noChanges: readonly string[] = [];

const getIdentityWarnings = (userId: string, peer: string, changed: readonly string[] = noChanges) => {
	const ownChanged = changed.includes(userId);
	return {
		ownChanged,
		peers: ownChanged ? changed.filter((id) => id !== userId) : changed,
		peerChanged: peer === userId ? ownChanged : changed.includes(peer),
	};
};

type DeviceChoice = Pick<MatrixDeviceList['devices'][number], 'deviceId' | 'fingerprint' | 'displayName'>;

export type MatrixVerificationPanelProps = {
	userId: string;
	devices: MatrixDeviceList['devices'];
	currentDeviceId: string;
	children: (props: { verify: (deviceId: string) => void; busy: boolean }) => ReactNode;
	identityChanges?: string[];
	offline?: boolean;
	onVerified: () => void;
};

const MatrixVerificationPanel = ({
	userId,
	devices,
	currentDeviceId,
	children,
	identityChanges,
	offline,
	onVerified,
}: MatrixVerificationPanelProps) => {
	const { t } = useTranslation();
	const [choosing, setChoosing] = useState(false);
	const { peer, state, active, busy: checking, error, run } = useMatrixVerification(userId, onVerified);
	const busy = checking || !!offline;
	const failed = error === 'verification';
	const own = peer === userId;
	const { ownChanged, peers, peerChanged } = getIdentityWarnings(userId, peer, identityChanges);
	const review = (mxid: string) => {
		setChoosing(true);
		void run({ type: 'poll' }, mxid);
	};
	const back = () => {
		setChoosing(false);
		if (!own) void run({ type: 'poll' }, userId);
	};
	const verify = (deviceId: string) => {
		if (deviceId === currentDeviceId) {
			review(userId);
			return;
		}
		setChoosing(false);
		void run({ type: 'request', deviceId }, userId);
	};
	const current = failed ? undefined : state;
	const getChoices = (): DeviceChoice[] | undefined => {
		if (!choosing || active || checking || !current) return;
		if (own) return ownVerificationDevices(devices, currentDeviceId, current.devices);
		if (peerChanged) return current.devices;
	};
	const choices = getChoices();

	const renderOutcome = () => {
		if (!current) return null;
		if (current.phase === 'done' && current.verified && !peerChanged) {
			return (
				<Callout type='success' data-testid='matrix-verify-done'>
					{t('Federation_Matrix_Verify_done', { peer, deviceId: current.deviceId })}
					{own && <Text>{t('Federation_Matrix_Verify_device_done')}</Text>}
				</Callout>
			);
		}
		if (current.phase !== 'cancelled') return null;
		if (own && current.missingSelfSigning) {
			return (
				<Callout type='warning' data-testid={`matrix-verify-missing-signing-${current.missingSelfSigning}`}>
					{current.missingSelfSigning === 'local'
						? t('Federation_Matrix_Verify_missing_signing_local')
						: t('Federation_Matrix_Verify_missing_signing_peer', { deviceId: current.deviceId })}
				</Callout>
			);
		}
		return (
			<Callout type={current.mismatched ? 'danger' : 'warning'} data-testid='matrix-verify-cancelled'>
				{current.mismatched && <Text>{t('Federation_Matrix_Verify_mismatched')}</Text>}
				{!current.mismatched && (
					<Text>{current.expired ? t('Federation_Matrix_Verify_expired') : t('Federation_Matrix_Verify_cancelled')}</Text>
				)}
				{own ? (
					<Text>{t('Federation_Matrix_Verify_device_stopped')}</Text>
				) : (
					<Text>{t('Federation_Matrix_Verify_check_peer', { peer })}</Text>
				)}
			</Callout>
		);
	};

	return (
		<Stack
			gap='x12'
			role='group'
			data-testid='matrix-verify'
			data-phase={current?.phase}
			aria-busy={busy}
			aria-label={t('Federation_Matrix_Verify')}
		>
			{ownChanged && (
				<Callout type='danger' data-testid='matrix-own-identity-changed'>
					{t('Federation_Matrix_Own_identity_changed')}
					<ButtonGroup>
						<Button disabled={busy || active} onPress={() => review(userId)}>
							{t('Federation_Matrix_Verify_again')}
						</Button>
					</ButtonGroup>
				</Callout>
			)}
			{peers.length > 0 && (
				<Callout type='danger' data-testid='matrix-identity-changed'>
					{t('Federation_Matrix_Identity_changed')}
					<ButtonGroup>
						{peers.map((mxid) => (
							<Button
								key={mxid}
								data-testid='matrix-verify-changed'
								data-peer={mxid}
								disabled={busy || active}
								onPress={() => review(mxid)}
							>
								{t('Federation_Matrix_Verify_again')}: {mxid}
							</Button>
						))}
					</ButtonGroup>
				</Callout>
			)}
			{children({ verify, busy: busy || active })}
			{(choosing || active || failed) && (
				<MatrixVerificationTarget
					peer={active || peerChanged || !own ? peer : undefined}
					own={own}
					busy={busy}
					onBack={choosing && !active ? back : undefined}
					onRefresh={!active || failed ? () => run({ type: 'poll' }) : undefined}
				/>
			)}
			{failed && (
				<Callout type='danger' data-testid='matrix-verify-error'>
					{t('Federation_Matrix_Verify_error')}
				</Callout>
			)}
			{renderOutcome()}
			{choices?.length === 0 && <Text>{t('Federation_Matrix_Verify_no_devices')}</Text>}
			{choices?.map(({ deviceId, fingerprint, displayName }) => (
				<Field key={deviceId}>
					{own && displayName && <Text>{displayName}</Text>}
					<Text>{deviceId}</Text>
					{!own && <CodeSnippet aria-label={t('Federation_Matrix_Device_fingerprint')}>{fingerprint}</CodeSnippet>}
					<ButtonGroup>
						<Button
							data-testid='matrix-verify-request'
							data-peer-device={deviceId}
							aria-label={`${t('Federation_Matrix_Verify_request')}: ${deviceId}`}
							disabled={busy}
							onPress={() => run({ type: 'request', deviceId })}
						>
							{t('Federation_Matrix_Verify_request')}
						</Button>
					</ButtonGroup>
				</Field>
			))}
			{active && state && !offline && (
				<MatrixVerificationChallenge
					key={state.flowId}
					peer={peer}
					state={state}
					failed={failed}
					busy={busy}
					run={run}
					own={own}
					imageError={error === 'image'}
				/>
			)}
		</Stack>
	);
};

export default MatrixVerificationPanel;
