import { Button, Callout } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import MatrixRecoveryDialog from '../recovery/MatrixRecoveryDialog.js';

type MatrixUnableToApproveProps = {
	deviceId: string;
	busy: boolean;
	onBack: () => void;
	onHelp: () => void;
	onRecover?: () => void;
};

const MatrixUnableToApprove = ({ deviceId, busy, onHelp, onRecover, onBack }: MatrixUnableToApproveProps) => {
	const { t } = useTranslation();
	return (
		<MatrixRecoveryDialog
			title={t('Federation_Matrix_Access_browser')}
			variant='warning'
			onClose={onBack}
			cancel={<Button onPress={onBack}>{t('Back')}</Button>}
			actions={
				<Button variant='primary' disabled={busy} onPress={onRecover ?? onHelp}>
					{onRecover ? t('Federation_Matrix_Access_key_instead') : t('Federation_Matrix_Access_help')}
				</Button>
			}
		>
			<Callout type='warning' data-testid='matrix-verify-missing-signing-peer'>
				{t('Federation_Matrix_Verify_missing_signing_peer', { deviceId })}
			</Callout>
		</MatrixRecoveryDialog>
	);
};

export default MatrixUnableToApprove;
