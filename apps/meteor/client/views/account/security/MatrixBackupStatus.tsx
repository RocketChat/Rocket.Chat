import { Callout, Field, Text } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import type { MatrixDeviceList } from '../../../lib/e2ee/matrix/MatrixClient';

export type MatrixBackupStatusProps = {
	state: NonNullable<MatrixDeviceList['backupState']>;
	failed: boolean;
	compact?: boolean;
	confirmed?: boolean;
};

const backupStatus = ({ state, failed, confirmed }: MatrixBackupStatusProps) => {
	if (state.rotation) {
		return 'rotating';
	}
	if (state.retryAt !== undefined) {
		return 'retry';
	}
	if (state.pending) {
		return 'pending';
	}
	if (failed || state.total !== state.backedUp) {
		return 'incomplete';
	}
	return confirmed === false ? 'uploaded' : 'complete';
};

const MatrixBackupStatus = (props: MatrixBackupStatusProps) => {
	const { t } = useTranslation();
	const { total, backedUp, pending, retryAt } = props.state;
	const status = backupStatus(props);
	if (props.compact && status === 'complete') {
		return (
			<Field data-testid='matrix-backup-status' data-status={status} aria-live='polite'>
				<Text data-testid='matrix-backed-up' fontScale='c1' color='status-font-on-success'>
					{t('Federation_Matrix_Backup_complete')}
				</Text>
			</Field>
		);
	}

	return (
		<Field data-testid='matrix-backup-status' data-status={status} aria-live='polite'>
			<Text>
				{t('Federation_Matrix_Backup_progress')}: {backedUp} / {total}
			</Text>
			{status === 'complete' && <Text data-testid='matrix-backed-up'>{t('Federation_Matrix_Backup_complete')}</Text>}
			{status === 'incomplete' && <Callout type='warning'>{t('Federation_Matrix_Backup_incomplete')}</Callout>}
			{retryAt !== undefined ? (
				<Callout type='warning'>
					{t('Federation_Matrix_Backup_retry')}: {new Date(retryAt).toLocaleTimeString()}
				</Callout>
			) : (
				pending && <Text>{t('Federation_Matrix_Backup_pending')}</Text>
			)}
		</Field>
	);
};

export default MatrixBackupStatus;
