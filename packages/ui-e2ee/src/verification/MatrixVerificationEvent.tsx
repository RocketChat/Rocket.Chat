import type { IRoom } from '@rocket.chat/core-typings';
import { Button, ButtonGroup, Callout, FieldGroup, MessageSystem, MessageSystemContainer, Stack, Text } from '@rocket.chat/fuselage';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import EncryptionNotices from '../layout/EncryptionNotices.js';
import MatrixVerificationChallenge from './MatrixVerificationChallenge.js';
import MatrixVerificationDialog from './MatrixVerificationDialog.js';
import { useMatrixVerification, type MatrixVerificationView } from './useMatrixVerification.js';
import { verificationNotices } from './verificationNotices.js';

export type MatrixVerificationEventProps = {
	onClose?: () => void;
	room: IRoom;
	userId: string;
	peer: string;
	onTrustChange: () => void;
};

const useEventSurface = ({ state, active, completed, error }: MatrixVerificationView & { active: boolean }, onClose?: () => void) => {
	const [review, setReview] = useState(false);
	const [dismissed, setDismissed] = useState(false);
	const stopped = state?.phase === 'cancelled';
	if (!stopped && review) setReview(false);
	if (active && dismissed) setDismissed(false);

	const close = onClose ?? (() => setDismissed(true));
	const dismiss = review ? () => setReview(false) : close;
	const hidden = !onClose && (dismissed || (!active && !completed && !stopped));
	const timeline = !onClose && !review && (state?.phase === 'incoming' || stopped || error === 'verification');
	const restartable = stopped && !review;
	const request = !active && !restartable && !completed && error !== 'verification' ? state : undefined;
	return { hidden, timeline, restartable, request, dismiss, restart: () => setReview(true) };
};

const MatrixVerificationEvent = ({ room, userId, peer, onTrustChange, onClose }: MatrixVerificationEventProps) => {
	const { t } = useTranslation();
	const notice = useId();
	const embedded = !!onClose;
	const verification = useMatrixVerification(userId, onTrustChange, { room, peer, onTrustLost: onTrustChange, embedded });
	const { hidden, timeline, restartable, request, dismiss, restart } = useEventSurface(verification, onClose);
	if (hidden) return null;

	const { state, active, busy, error, run, completed } = verification;
	const failed = error === 'verification';
	const incoming = state?.phase === 'incoming';
	const result = state?.phase === 'done' && state.verified;

	const challenge = active && state && (
		<MatrixVerificationChallenge
			key={state.flowId}
			peer={peer}
			state={state}
			failed={failed}
			busy={busy}
			run={run}
			inRoom
			onClose={onClose}
		/>
	);
	const prompt = request && (
		<>
			<Text>{t('Federation_Matrix_Verify_dm', { peer })}</Text>
			<Callout type='info' id={notice}>
				{t('Federation_Matrix_Verify_timeline_notice')}
			</Callout>
			{!request.devices.length && <Text>{t('Federation_Matrix_Verify_no_devices')}</Text>}
		</>
	);
	const status = () => {
		if (!state && !failed) return <Text role='status'>{t('Loading')}</Text>;
		return (
			<EncryptionNotices
				notices={verificationNotices(
					{
						state: result || restartable ? state : undefined,
						failed,
						verified: t('Federation_Matrix_Verify_person_done', { peer }),
						cancelledHint: state?.expired ? undefined : t('Federation_Matrix_Verify_check_peer', { peer }),
					},
					t,
				)}
			/>
		);
	};
	const actions = () => {
		if (failed)
			return (
				<Button disabled={busy} onPress={() => run({ type: 'poll' })}>
					{t('Refresh')}
				</Button>
			);
		if (restartable) {
			return (
				<Button variant='primary' disabled={busy} onPress={restart}>
					{t('Federation_Matrix_Verify_restart')}
				</Button>
			);
		}
		if (!request) return null;
		return (
			<Button
				key='request'
				variant='primary'
				data-testid='matrix-verify-request'
				aria-describedby={notice}
				disabled={busy || !request.devices.length}
				onPress={() => run({ type: 'requestRoom', timeline: true })}
			>
				{result ? t('Federation_Matrix_Verify_again') : t('Federation_Matrix_Verify_request')}
			</Button>
		);
	};

	const title = incoming ? t('Federation_Matrix_Verify_request_from', { peer }) : t('Federation_Matrix_Verify_dm_title', { peer });
	if (timeline) {
		return (
			<MessageSystem role='listitem' aria-label={title} tabIndex={0}>
				<MessageSystemContainer>
					<Callout type={restartable || failed ? 'warning' : 'info'} title={title} data-testid='matrix-verify-event'>
						<Stack gap='x8' aria-busy={busy}>
							{challenge}
							{status()}
							{(failed || restartable) && (
								<ButtonGroup wrap>
									{!active && <Button onPress={dismiss}>{t('Close')}</Button>}
									{actions()}
								</ButtonGroup>
							)}
						</Stack>
					</Callout>
				</MessageSystemContainer>
			</MessageSystem>
		);
	}
	if (active && !failed) return challenge;
	const actionLabel = request ? t('Cancel') : t('Close');
	const heading = request ? t('Federation_Matrix_Verify_user') : title;
	return (
		<MatrixVerificationDialog
			embedded={embedded}
			phase={state?.phase}
			busy={busy}
			title={completed && !failed ? t('Federation_Matrix_Verify_success') : heading}
			onClose={dismiss}
			cancel={
				<Button variant={completed ? 'primary' : undefined} onPress={dismiss}>
					{completed ? t('Done') : actionLabel}
				</Button>
			}
			actions={actions()}
		>
			{failed && challenge}
			{!embedded && completed ? <FieldGroup data-testid='matrix-verify-event'>{status()}</FieldGroup> : status()}
			{prompt}
		</MatrixVerificationDialog>
	);
};

export default MatrixVerificationEvent;
