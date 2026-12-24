import { Button, ButtonGroup, Callout, FieldGroup, Text } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import type { MatrixDeviceList } from '../../../lib/e2ee/matrix/MatrixClient';

type MatrixSigningStatusProps = {
	list: MatrixDeviceList;
	busy: boolean;
	onRetry?: () => void;
};

const MatrixSigningStatus = ({ list, busy, onRetry }: MatrixSigningStatusProps) => {
	const { t } = useTranslation();
	const needsBackup = list.recoveryEnabled && (!list.hasBackupKey || list.backupStale);
	return (
		<Callout type={list.signingTransferPending ? 'info' : 'warning'} role='status' data-testid='matrix-signing-incomplete'>
			<FieldGroup>
				<Text>{list.signingTransferPending ? t('Federation_Matrix_Signing_pending') : t('Federation_Matrix_Signing_incomplete')}</Text>
				{onRetry && (
					<>
						<Text>{needsBackup ? t('Federation_Matrix_Retry_signing_backup') : t('Federation_Matrix_Retry_signing_hint')}</Text>
						<ButtonGroup>
							<Button data-testid='matrix-retry-signing' disabled={busy} onPress={onRetry}>
								{t('Federation_Matrix_Retry_signing')}
							</Button>
						</ButtonGroup>
					</>
				)}
			</FieldGroup>
		</Callout>
	);
};

export default MatrixSigningStatus;
