import type { VerificationState } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { Button, ButtonGroup, FieldHint, FieldRow, Text } from '@rocket.chat/fuselage';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import MatrixVerificationEmoji from '../layout/MatrixVerificationEmoji.js';
import MatrixQrDisplay from './MatrixQrDisplay.js';
import MatrixVerificationDialog from './MatrixVerificationDialog.js';
import MatrixVerificationMethods from './MatrixVerificationMethods.js';
import type { MatrixVerificationIntent } from './useMatrixVerification.js';

export type MatrixVerificationChallengeProps = {
	peer: string;
	state: VerificationState;
	failed: boolean;
	busy: boolean;
	inRoom?: boolean;
	own?: boolean;
	deviceLabel?: string;
	onClose?: () => void;
	imageError?: boolean;
	run: (action: MatrixVerificationIntent) => void;
};

const MatrixVerificationChallenge = ({
	peer,
	state,
	failed,
	busy,
	run,
	inRoom = false,
	own,
	deviceLabel,
	onClose,
	imageError,
}: MatrixVerificationChallengeProps) => {
	const { t } = useTranslation();
	const id = useId();
	const { flowId } = state;
	if (!flowId) {
		return state.phase === 'waiting' && !failed ? <Text role='status'>{t('Federation_Matrix_Verify_pending')}</Text> : null;
	}
	const phase = failed ? undefined : state.phase;
	const incoming = phase === 'incoming';
	const noticeId = inRoom && state.timeline && incoming ? id : undefined;
	const { emoji, emojiDescriptions } = state;
	const comparison = phase === 'sas' && emoji?.length === 7 && emojiDescriptions?.length === 7;

	const cancel = () => {
		if (!busy) run({ type: 'cancel', flowId });
	};
	const cancelButton = (
		<Button disabled={busy} data-testid='matrix-verify-cancel' aria-describedby={noticeId} onPress={cancel}>
			{incoming ? t('Decline') : t('Cancel')}
		</Button>
	);
	if (failed) return <ButtonGroup>{cancelButton}</ButtonGroup>;

	const renderContent = () => {
		const { deviceId, qr, confirmed } = state;
		return (
			<>
				{deviceId && !(comparison && deviceLabel) && (
					<Text breakWords>{deviceLabel ?? t('Federation_Matrix_Verify_target', { peer, deviceId })}</Text>
				)}
				{incoming && <Text>{t('Federation_Matrix_Verify_incoming')}</Text>}
				{noticeId && <FieldHint id={noticeId}>{t('Federation_Matrix_Verify_timeline_notice')}</FieldHint>}
				{own && (incoming || phase === 'ready') && (
					<Text>{deviceLabel ? t('Federation_Matrix_Access_check_device') : t('Federation_Matrix_Verify_own_device')}</Text>
				)}
				{phase === 'requested' && <Text>{t('Federation_Matrix_Verify_requested', { peer })}</Text>}
				{phase === 'waiting' && <Text>{confirmed ? t('Federation_Matrix_Verify_pending') : t('Federation_Matrix_Verify_waiting')}</Text>}
				{phase === 'ready' && (
					<MatrixVerificationMethods state={state} flowId={flowId} busy={busy} inRoom={inRoom} run={run} imageError={imageError} />
				)}
				{phase === 'qr' && qr && (
					<>
						<Text>{t('Federation_Matrix_Verify_qr_hint')}</Text>
						<FieldRow>
							<MatrixQrDisplay pixels={qr} />
						</FieldRow>
					</>
				)}
				{comparison && (
					<>
						<Text>{own ? t('Federation_Matrix_Verify_own_compare') : t('Federation_Matrix_Verify_compare')}</Text>
						<MatrixVerificationEmoji emoji={emoji} descriptions={emojiDescriptions} />
					</>
				)}
				{phase === 'sas' && !comparison && <Text>{t('Federation_Matrix_Verify_incomplete')}</Text>}
				{phase === 'scanned' && <Text>{t('Federation_Matrix_Verify_scanned')}</Text>}
				{own && (comparison || phase === 'scanned' || phase === 'ready') && (
					<FieldHint>{t('Federation_Matrix_Verify_share_signing')}</FieldHint>
				)}
			</>
		);
	};
	const actions = (
		<>
			{incoming && (
				<Button
					variant='primary'
					disabled={busy}
					data-testid='matrix-verify-accept'
					aria-describedby={noticeId}
					onPress={() => run({ type: 'accept', flowId })}
				>
					{t('Accept')}
				</Button>
			)}
			{(comparison || phase === 'scanned') && (
				<>
					<Button
						variant='secondary-danger'
						disabled={busy}
						data-testid='matrix-verify-mismatch'
						onPress={() => run({ type: 'mismatch', flowId })}
					>
						{comparison ? t('Federation_Matrix_Verify_mismatch') : t('Federation_Matrix_Verify_reject_scan')}
					</Button>
					<Button variant='primary' disabled={busy} data-testid='matrix-verify-confirm' onPress={() => run({ type: 'confirm', flowId })}>
						{comparison ? t('Federation_Matrix_Verify_match') : t('Federation_Matrix_Verify_confirm_scan')}
					</Button>
				</>
			)}
		</>
	);
	if (incoming && !onClose && !deviceLabel) {
		return (
			<>
				{renderContent()}
				<ButtonGroup wrap>
					{cancelButton}
					{actions}
				</ButtonGroup>
			</>
		);
	}

	const title = () => {
		switch (phase) {
			case 'sas':
				return t('Federation_Matrix_Verify_sas');
			case 'qr':
			case 'scanned':
				return t('Federation_Matrix_Verify_qr');
			case 'incoming':
				return deviceLabel ? t('Federation_Matrix_Access_browser') : t('Federation_Matrix_Verify_request_from', { peer });
			default:
				return own ? t('Federation_Matrix_Verify_device') : t('Federation_Matrix_Verify_dm_title', { peer });
		}
	};
	return (
		<MatrixVerificationDialog
			embedded={!!onClose}
			phase={phase}
			busy={busy}
			title={title()}
			onClose={incoming && onClose ? onClose : cancel}
			cancel={cancelButton}
			actions={actions}
		>
			{renderContent()}
		</MatrixVerificationDialog>
	);
};

export default MatrixVerificationChallenge;
