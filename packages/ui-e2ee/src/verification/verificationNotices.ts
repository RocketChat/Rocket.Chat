import type { VerificationState } from '@rocket.chat/e2ee-matrix/MatrixClient';
import type { TFunction } from 'i18next';

import type { EncryptionNotice } from '../layout/EncryptionNoticeItem.js';

type VerificationOutcome = {
	state?: VerificationState;
	failed: boolean;
	verified: EncryptionNotice['text'];
	cancelledHint?: string;
};

const cancelledText = ({ mismatched, expired }: VerificationState, t: TFunction) => {
	if (mismatched) return t('Federation_Matrix_Verify_mismatched');
	return expired ? t('Federation_Matrix_Verify_expired') : t('Federation_Matrix_Verify_cancelled');
};

/** How a verification ended, or nothing while it is still running. */
export const verificationNotices = ({ state, failed, verified, cancelledHint }: VerificationOutcome, t: TFunction): EncryptionNotice[] => {
	if (failed) return [{ id: 'matrix-verify-error', type: 'danger', text: t('Federation_Matrix_Verify_error') }];
	if (state?.phase === 'done' && state.verified) return [{ id: 'matrix-verify-done', type: 'success', text: verified }];
	if (state?.phase !== 'cancelled') return [];
	const text = cancelledText(state, t);
	return [
		{
			id: 'matrix-verify-cancelled',
			type: state.mismatched ? 'danger' : 'warning',
			text: cancelledHint ? [text, cancelledHint] : text,
		},
	];
};
