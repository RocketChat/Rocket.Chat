import { Callout, Text } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import type { VerificationState } from '../../../lib/e2ee/matrix/MatrixClient';

type MatrixVerificationOutcomeProps = {
	state?: VerificationState;
	failed: boolean;
	verified: ReactNode;
	cancelledHint?: ReactNode;
};

const MatrixVerificationOutcome = ({ state, failed, verified, cancelledHint }: MatrixVerificationOutcomeProps) => {
	const { t } = useTranslation();
	if (failed) {
		return (
			<Callout type='danger' data-testid='matrix-verify-error'>
				{t('Federation_Matrix_Verify_error')}
			</Callout>
		);
	}
	if (state?.phase === 'done' && state.verified) {
		return (
			<Callout type='success' data-testid='matrix-verify-done'>
				{verified}
			</Callout>
		);
	}
	if (state?.phase !== 'cancelled') return null;
	return (
		<Callout type={state.mismatched ? 'danger' : 'warning'} data-testid='matrix-verify-cancelled'>
			{state.mismatched && <Text>{t('Federation_Matrix_Verify_mismatched')}</Text>}
			{!state.mismatched && <Text>{state.expired ? t('Federation_Matrix_Verify_expired') : t('Federation_Matrix_Verify_cancelled')}</Text>}
			{cancelledHint}
		</Callout>
	);
};

export default MatrixVerificationOutcome;
