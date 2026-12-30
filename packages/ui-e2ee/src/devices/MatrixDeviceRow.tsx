import type { MatrixDeviceList } from '@rocket.chat/e2ee-matrix/MatrixClient';
import {
	Button,
	ButtonGroup,
	Callout,
	CodeSnippet,
	Field,
	FieldError,
	FieldHint,
	FieldLabel,
	FieldRow,
	Icon,
	Stack,
	Tag,
	Text,
	TextInput,
} from '@rocket.chat/fuselage';
import { CopyableCode } from '@rocket.chat/ui-client';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import EncryptionDialog from '../layout/EncryptionDialog.js';
import { deviceLabel } from './deviceLabel.js';
import DeviceRow from './DeviceRow.js';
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

	const { name, hint } = deviceLabel(device, current, t);
	const hasActions = [onApprove, !pending && onVerify, onReset, onRevoke].some(Boolean);
	const renderStatus = () => {
		if (!pending) {
			return (
				<Stack direction='row' align='center' gap='x4'>
					<Icon name='shield-check' color='status-font-on-success' size='x16' />
					<Text fontScale='p2'>{t('Active')}</Text>
				</Stack>
			);
		}
		if (!onVerify) return <Tag variant='secondary-warning'>{t('Pending')}</Tag>;
		return (
			<Button size='small' variant='primary' disabled={verificationBusy} onPress={() => onVerify(deviceId)}>
				{t('Verify')}
			</Button>
		);
	};

	return (
		<Stack gap='x12' role='group' aria-label={deviceId} data-device-id={deviceId} data-device-status={status} data-current-device={current}>
			<DeviceRow
				name={name}
				hint={hint}
				status={renderStatus()}
				detailsLabel={t('Details')}
				expanded={expanded}
				onToggle={() => {
					setExpanded(!expanded);
					setEntered('');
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
					{current && (
						<CopyableCode data-testid='matrix-fingerprint' label={t('Federation_Matrix_Device_fingerprint')} code={fingerprint} />
					)}
					{!current && status === 'active' && (
						<CodeSnippet data-testid='matrix-fingerprint' aria-label={t('Federation_Matrix_Device_fingerprint')}>
							{fingerprint}
						</CodeSnippet>
					)}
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
					{hasActions && (
						<ButtonGroup wrap>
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
					)}
				</Stack>
			)}
			{review === 'provide' && onProvide && (
				<EncryptionDialog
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
				</EncryptionDialog>
			)}
			{review === 'revoke' && onRevoke && (
				<EncryptionDialog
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
				</EncryptionDialog>
			)}
		</Stack>
	);
};

export default MatrixDeviceRow;
