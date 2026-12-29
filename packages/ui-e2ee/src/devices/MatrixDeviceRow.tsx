import type { MatrixDeviceList } from '@rocket.chat/e2ee-matrix/MatrixClient';
import {
	Button,
	ButtonGroup,
	Callout,
	CodeSnippet,
	Divider,
	Field,
	FieldError,
	FieldHint,
	FieldLabel,
	FieldRow,
	Stack,
	Text,
	TextInput,
} from '@rocket.chat/fuselage';
import { useClipboard } from '@rocket.chat/fuselage-hooks';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import MatrixRecoveryDialog from '../recovery/MatrixRecoveryDialog.js';
import DeviceSummary from './DeviceSummary.js';
import MatrixDeviceName from './MatrixDeviceName.js';

export type MatrixDeviceRowProps = {
	device: MatrixDeviceList['devices'][number];
	signing: boolean;
	lastPossibleSigner: boolean;
	onVerify?: (deviceId: string) => void;
	verificationBusy: boolean;
	onRename?: (deviceId: string, name: string) => Promise<void>;
	onApprove?: (deviceId: string, fingerprint: string) => Promise<void>;
	onRevoke?: (deviceId: string) => void;
	onReset?: () => void;
	onProvide?: (deviceId: string) => void;
	currentDeviceId: string;
	recoveryEnabled?: boolean;
};

const MatrixDeviceRow = ({
	device,
	signing,
	lastPossibleSigner,
	onVerify,
	verificationBusy,
	onRename,
	onApprove,
	onRevoke,
	onReset,
	onProvide,
	currentDeviceId,
	recoveryEnabled,
}: MatrixDeviceRowProps) => {
	const { t } = useTranslation();
	const id = useId();
	const { deviceId, fingerprint, status } = device;
	const current = deviceId === currentDeviceId;
	const [expanded, setExpanded] = useState(false);
	const pending = status === 'pending';
	const [copyFailed, setCopyFailed] = useState(false);
	const { copy, hasCopied } = useClipboard(fingerprint, {
		onCopyError: () => setCopyFailed(true),
		onCopySuccess: () => setCopyFailed(false),
	});
	const [entered, setEntered] = useState('');
	const [review, setReview] = useState<'provide' | 'revoke'>();
	if (review && !(review === 'provide' ? onProvide : onRevoke)) setReview(undefined);
	const mismatch = entered.length >= fingerprint.length && entered !== fingerprint;
	const renderRevocationWarning = () => {
		if (lastPossibleSigner) {
			return (
				<Callout type='warning' data-testid='matrix-revoke-last-signer'>
					{t('Federation_Matrix_Revoke_last_signer_warning')}
				</Callout>
			);
		}
		return signing ? <Callout type='warning'>{t('Federation_Matrix_Revoke_primary_warning')}</Callout> : null;
	};

	return (
		<Stack gap='x12' role='group' aria-label={deviceId} data-device-id={deviceId} data-device-status={status} data-current-device={current}>
			<Divider flush />
			<DeviceSummary
				device={device}
				current={current}
				expanded={expanded}
				onVerify={onVerify}
				verificationBusy={verificationBusy}
				onToggle={() => {
					setExpanded(!expanded);
					setEntered('');
					setCopyFailed(false);
				}}
			/>
			{!current && !pending && device.interruptedRecovery && (
				<Callout type='warning' data-testid='matrix-interrupted-device'>
					{t('Federation_Matrix_Interrupted_device', { deviceId })}
				</Callout>
			)}
			{onProvide && (
				<ButtonGroup>
					<Button data-testid='matrix-provide-secrets' onPress={() => setReview('provide')}>
						{t('Federation_Matrix_Provide_secrets')}
					</Button>
				</ButtonGroup>
			)}
			{expanded && (
				<Stack gap='x12'>
					<Text breakWords>
						{t('Device_ID')}: {deviceId}
					</Text>
					{signing && <FieldHint>{t('Federation_Matrix_Device_primary')}</FieldHint>}
					{onRename && <MatrixDeviceName name={device.displayName} onSave={(value) => onRename(deviceId, value)} />}
					{(current || status === 'active') && (
						<CodeSnippet data-testid='matrix-fingerprint' aria-label={t('Federation_Matrix_Device_fingerprint')}>
							{fingerprint}
						</CodeSnippet>
					)}
					{copyFailed && <FieldHint role='status'>{t('Federation_Matrix_Recovery_copy_failed')}</FieldHint>}
					{onApprove && (
						<Field>
							<FieldLabel htmlFor={id}>{t('Federation_Matrix_Device_fingerprint')}</FieldLabel>
							<FieldRow>
								<TextInput
									id={id}
									value={entered}
									onChange={(event) => setEntered(event.currentTarget.value)}
									autoComplete='off'
									spellCheck={false}
									aria-invalid={mismatch}
									aria-describedby={mismatch ? `${id}-error` : `${id}-hint`}
								/>
							</FieldRow>
							<FieldHint id={`${id}-hint`}>{t('Federation_Matrix_Device_approval_hint')}</FieldHint>
							{mismatch && <FieldError id={`${id}-error`}>{t('Federation_Matrix_Device_mismatch')}</FieldError>}
						</Field>
					)}
					<ButtonGroup wrap>
						{current && (
							<Button disabled={hasCopied} onPress={() => copy()}>
								{hasCopied ? t('Copied') : t('Copy')}
							</Button>
						)}
						{onApprove && (
							<Button variant='primary' disabled={entered !== fingerprint} onPress={() => onApprove(deviceId, entered)}>
								{t('Federation_Matrix_Approve_device')}
							</Button>
						)}
						{!pending && onVerify && (
							<Button disabled={verificationBusy} onPress={() => onVerify(deviceId)}>
								{t('Verify')}
							</Button>
						)}
						{onReset && (
							<Button variant='secondary-danger' data-testid='matrix-reset-identity' onPress={onReset}>
								{t('Federation_Matrix_Reset_identity')}
							</Button>
						)}
						{onRevoke && (
							<Button variant='secondary-danger' onPress={() => setReview('revoke')}>
								{t('Federation_Matrix_Revoke_device')}
							</Button>
						)}
					</ButtonGroup>
				</Stack>
			)}
			{review === 'provide' && onProvide && (
				<MatrixRecoveryDialog
					title={t('Federation_Matrix_Provide_secrets')}
					onClose={() => setReview(undefined)}
					actions={
						<Button variant='primary' onPress={() => onProvide(deviceId)}>
							{t('Federation_Matrix_Send_secrets')}
						</Button>
					}
				>
					<Text>{t('Federation_Matrix_Provide_description', { deviceId, currentDeviceId })}</Text>
					<CodeSnippet aria-label={t('Federation_Matrix_Device_fingerprint')}>{fingerprint}</CodeSnippet>
					<Text>{recoveryEnabled ? t('Federation_Matrix_Provide_backup') : t('Federation_Matrix_Provide_signing')}</Text>
				</MatrixRecoveryDialog>
			)}
			{review === 'revoke' && onRevoke && (
				<MatrixRecoveryDialog
					title={t('Federation_Matrix_Revoke_device')}
					variant='danger'
					onClose={() => setReview(undefined)}
					actions={
						<Button variant='danger' onPress={() => onRevoke(deviceId)}>
							{t('Federation_Matrix_Revoke_access')}
						</Button>
					}
				>
					<Text>{t('Federation_Matrix_Revoke_description', { deviceId })}</Text>
					{renderRevocationWarning()}
				</MatrixRecoveryDialog>
			)}
		</Stack>
	);
};

export default MatrixDeviceRow;
