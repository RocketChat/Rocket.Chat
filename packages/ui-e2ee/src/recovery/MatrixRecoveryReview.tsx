import { Button, ButtonGroup, Callout, LinkButton, Text } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import { useDeviceNotices } from '../devices/deviceNotices.js';
import type { MatrixDeviceStatus } from '../devices/useMatrixDevices.js';
import EncryptionNotices from '../layout/EncryptionNotices.js';
import MatrixRecoveryDialog from './MatrixRecoveryDialog.js';
import MatrixRecoveryInput from './MatrixRecoveryInput.js';

export type MatrixRecoveryStep = 'restore' | 'recovering' | 'rotate' | 'reset';

export type MatrixRecoveryReviewProps = {
	actions: {
		rotate: () => Promise<void>;
		reset: () => Promise<void>;
		request: () => Promise<void>;
		restore: () => Promise<void>;
		recover: (key: string) => Promise<void>;
	};
	state: MatrixDeviceStatus;
	canManageBackup?: boolean;
	canRecover?: boolean;
	canRequest?: boolean;
} & (
	| {
			step: MatrixRecoveryStep;
			onStep: (next?: MatrixRecoveryStep) => void;
			onDismiss?: never;
			onFindKey?: never;
			canVerify?: never;
			canReset?: boolean;
			onManage?: () => void;
	  }
	| {
			step: 'restore' | 'recovering';
			onStep?: never;
			onDismiss: () => void;
			onFindKey?: () => void;
			canVerify?: boolean;
			canReset?: never;
			onManage?: never;
	  }
);

const MatrixRecoveryReview = ({
	step,
	onStep,
	onDismiss,
	onFindKey,
	state,
	actions,
	canManageBackup,
	canRecover,
	canRequest,
	canVerify,
	canReset,
	onManage,
}: MatrixRecoveryReviewProps) => {
	const { t } = useTranslation();
	const { rotate, reset, request, restore, recover } = actions;
	const failure = useDeviceNotices(step === 'recovering' && typeof state !== 'string' ? { notice: state.notice } : 'loading');
	if (typeof state === 'string') return null;
	const { list, offline } = state;
	const close = onDismiss ?? (() => onStep?.());
	const confirm = (action: () => Promise<void>) => () => {
		onStep?.();
		void action();
	};

	if (step === 'rotate') {
		return (
			<MatrixRecoveryDialog
				variant='danger'
				title={t('Federation_Matrix_Rotate_recovery')}
				onClose={close}
				actions={
					<Button variant='danger' onPress={confirm(rotate)}>
						{t('Federation_Matrix_Prepare_replacement_key')}
					</Button>
				}
			>
				<Callout type='warning'>{t('Federation_Matrix_Rotate_warning')}</Callout>
			</MatrixRecoveryDialog>
		);
	}

	if (step === 'reset') {
		return (
			<MatrixRecoveryDialog
				variant='danger'
				title={t('Federation_Matrix_Reset_identity')}
				onClose={close}
				actions={
					<Button variant='danger' onPress={confirm(reset)}>
						{t('Federation_Matrix_Reset_identity_confirm')}
					</Button>
				}
			>
				<Callout type='danger'>{t('Federation_Matrix_Reset_warning')}</Callout>
				<Text>{t('Federation_Matrix_Reset_reauth')}</Text>
				{(canManageBackup || canRecover) && (
					<ButtonGroup>
						<Button onPress={() => onStep('restore')}>{t('Federation_Matrix_Restore_history')}</Button>
					</ButtonGroup>
				)}
			</MatrixRecoveryDialog>
		);
	}

	return (
		<MatrixRecoveryDialog
			title={onFindKey ? t('Federation_Matrix_Access_recover_title') : t('Federation_Matrix_Restore_history')}
			onClose={close}
			cancel={onFindKey && <Button onPress={close}>{t('Back')}</Button>}
			actions={
				canManageBackup && (
					<Button variant='primary' onPress={confirm(restore)}>
						{t('Federation_Matrix_Restore_confirm')}
					</Button>
				)
			}
		>
			{!onFindKey && <Text>{t('Federation_Matrix_Restore_explanation')}</Text>}
			{offline && <Callout type='warning'>{t('Federation_Matrix_Device_error')}</Callout>}
			<EncryptionNotices notices={failure} />
			{canRecover && (
				<MatrixRecoveryInput
					disabled={offline}
					onRecover={(key) => {
						onStep?.('recovering');
						return recover(key);
					}}
				/>
			)}
			{onFindKey && !offline && (
				<Text>
					<LinkButton onPress={onFindKey}>{t('Federation_Matrix_Access_find')}</LinkButton>
				</Text>
			)}
			{canVerify && !onFindKey && (
				<ButtonGroup>
					<Button is='a' href='/account/security#matrix-verify' onPress={close}>
						{t('Federation_Matrix_Access_verify')}
					</Button>
				</ButtonGroup>
			)}
			{canRequest && list && (
				<>
					<Text>
						{t('Federation_Matrix_Recovery_request_hint', {
							devices: list.devices
								.filter(({ status, deviceId }) => status === 'active' && deviceId !== list.currentDeviceId)
								.map(({ deviceId }) => deviceId)
								.join(', '),
						})}
					</Text>
					<ButtonGroup>
						<Button data-testid='matrix-request-secrets' onPress={confirm(request)}>
							{t('Federation_Matrix_Request_secrets')}
						</Button>
					</ButtonGroup>
				</>
			)}
			{(onManage || canReset) && (
				<ButtonGroup wrap>
					{onManage && <Button onPress={onManage}>{t('Manage')}</Button>}
					{canReset && (
						<Button variant='secondary-danger' data-testid='matrix-reset-identity' onPress={() => onStep('reset')}>
							{t('Federation_Matrix_Reset_identity')}
						</Button>
					)}
				</ButtonGroup>
			)}
		</MatrixRecoveryDialog>
	);
};

export default MatrixRecoveryReview;
