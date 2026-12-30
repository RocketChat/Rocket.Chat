import type { MatrixDeviceList } from '@rocket.chat/e2ee-matrix/MatrixClient';
import type { TFunction } from 'i18next';

import type { EncryptionNotice } from '../layout/EncryptionNoticeItem.js';
import type { EncryptionNoticeGroup } from '../layout/EncryptionNotices.js';

type BackupProgress = {
	state: NonNullable<MatrixDeviceList['backupState']>;
	failed: boolean;
	compact?: boolean;
	confirmed?: boolean;
};

const backupStatus = ({ state, failed, confirmed }: BackupProgress) => {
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

const progressNotices = (progress: BackupProgress, status: string, t: TFunction): EncryptionNotice[] => {
	const { total, backedUp, pending, retryAt } = progress.state;
	const complete = { id: 'matrix-backed-up', text: t('Federation_Matrix_Backup_complete') };
	if (progress.compact && status === 'complete') return [{ ...complete, type: 'success-text' }];

	const notices: EncryptionNotice[] = [{ type: 'text', text: `${t('Federation_Matrix_Backup_progress')}: ${backedUp} / ${total}` }];
	if (status === 'complete') notices.push({ ...complete, type: 'text' });
	if (status === 'incomplete') notices.push({ type: 'warning', text: t('Federation_Matrix_Backup_incomplete') });
	if (retryAt !== undefined) {
		notices.push({ type: 'warning', text: `${t('Federation_Matrix_Backup_retry')}: ${new Date(retryAt).toLocaleTimeString()}` });
	} else if (pending) {
		notices.push({ type: 'text', text: t('Federation_Matrix_Backup_pending') });
	}
	return notices;
};

export const backupNotices = (progress: BackupProgress, t: TFunction): EncryptionNoticeGroup => {
	const status = backupStatus(progress);
	return { id: 'matrix-backup-status', status, announce: 'polite', notices: progressNotices(progress, status, t) };
};
