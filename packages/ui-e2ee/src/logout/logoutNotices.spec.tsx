import type { MatrixDeviceList } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import { useTranslation } from 'react-i18next';

import EncryptionNotices from '../layout/EncryptionNotices.js';
import { logoutNotices } from './logoutNotices.js';
import { matrixLogoutStatus } from './useMatrixLogout.js';

const backup = { total: 3, backedUp: 3, pending: false };
const account: MatrixDeviceList = {
	userId: '@john:rc.test',
	currentDeviceId: 'ONE',
	primaryDeviceId: 'TWO',
	recoveryEnabled: true,
	hasBackupKey: true,
	backupVersion: '1',
	backupState: backup,
	offlineDelivery: 'ready',
	devices: [
		{ deviceId: 'ONE', status: 'active', fingerprint: 'one' },
		{ deviceId: 'TWO', status: 'active', fingerprint: 'two' },
	],
};

it.each<[Partial<MatrixDeviceList>, string]>([
	[{ recoveryEnabled: false }, 'unprotected'],
	[{ backupStale: true }, 'stale'],
	[{ hasBackupKey: false }, 'locked'],
	[{ devices: [{ ...account.devices[0], status: 'pending' }, account.devices[1]] }, 'locked'],
	[{ backupState: undefined }, 'unconfirmed'],
	[{ backupVersion: undefined }, 'unconfirmed'],
	[{ verifiedSiblingId: 'TWO' }, 'normal'],
	[{ offlineDelivery: 'unavailable', verifiedSiblingId: 'TWO' }, 'normal'],
	[{ offlineDelivery: 'unavailable' }, 'delivery-unavailable'],
	[{ offlineDelivery: 'unavailable', backupState: { ...backup, pending: true } }, 'delivery-unavailable'],
	[{ offlineDelivery: 'unavailable', backupState: { ...backup, backedUp: 1 } }, 'incomplete'],
	[{ offlineDelivery: undefined }, 'delivery-unavailable'],
	[{ verifiedSiblingId: 'ONE' }, 'ready'],
	[{ verifiedSiblingId: 'MISSING' }, 'ready'],
	[{ verifiedSiblingId: 'TWO', devices: [account.devices[0], { ...account.devices[1], interruptedRecovery: true }] }, 'ready'],
	[{ verifiedSiblingId: 'TWO', backupState: { ...backup, retryAt: 123 } }, 'incomplete'],
	[{ verifiedSiblingId: 'TWO', backupState: { ...backup, pending: true } }, 'incomplete'],
	[{ verifiedSiblingId: 'TWO', hasBackupKey: false }, 'locked'],
	[{ verifiedSiblingId: 'TWO', devices: [account.devices[0], { ...account.devices[1], status: 'pending' }] }, 'ready'],
	[{ backupState: { ...backup, pending: true } }, 'incomplete'],
	[{ backupState: { ...backup, retryAt: 123 } }, 'incomplete'],
	[{ backupState: { ...backup, backedUp: 2 } }, 'incomplete'],
	[{ backupState: { ...backup, rotation: 'ready' } }, 'rotating'],
	[{}, 'ready'],
])('does not treat a sibling or local counts as recovery proof: %j → %s', (changes, status) => {
	expect(matrixLogoutStatus({ ...account, ...changes })).toBe(status);
});

const LogoutNotices = ({ list }: { list: MatrixDeviceList }) => {
	const { t } = useTranslation();
	return <EncryptionNotices notices={[logoutNotices({ list, status: matrixLogoutStatus(list) }, t)]} />;
};

const show = (list: MatrixDeviceList) => render(<LogoutNotices list={list} />, { wrapper: mockAppRoot().build() });

it('warns while an upload is still pending even with equal counts and another active signing device', () => {
	show({ ...account, backupState: { ...backup, pending: true } });
	expect(screen.getByTestId('matrix-logout-warning')).toBeVisible();
	expect(screen.queryByTestId('matrix-logout-other-device')).not.toBeInTheDocument();
	expect(screen.getByTestId('matrix-backup-status')).toHaveAttribute('data-status', 'pending');
	expect(screen.getByText('Federation_Matrix_Backup_pending')).toBeVisible();
	expect(screen.queryByTestId('matrix-logout-verified')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-backed-up')).not.toBeInTheDocument();
});

it.each([undefined, 'TWO'])(
	'does not present an interrupted restore as ready or as an upload failure (sibling: %s)',
	(verifiedSiblingId) => {
		show({ ...account, verifiedSiblingId, backupState: { ...backup, restorePending: true } });
		expect(screen.getByTestId('matrix-logout-status')).toHaveAttribute('data-status', 'restore-pending');
		expect(screen.getByTestId('matrix-restore-pending')).toHaveTextContent('Federation_Matrix_Restore_pending');
		expect(screen.queryByTestId('matrix-logout-last-device')).not.toBeInTheDocument();
		expect(screen.queryByTestId('matrix-logout-other-device')).not.toBeInTheDocument();
		expect(screen.queryByText('Federation_Matrix_Backup_incomplete')).not.toBeInTheDocument();
	},
);

it('still reports unfinished uploads while a restore is pending', () => {
	show({ ...account, backupState: { ...backup, pending: true, restorePending: true } });
	expect(screen.getByTestId('matrix-backup-status')).toHaveAttribute('data-status', 'pending');
	expect(screen.getByTestId('matrix-restore-pending')).toBeVisible();
});

it('warns about a replaced backup instead of offering a retry for the old version', () => {
	show({ ...account, hasBackupKey: false, backupStale: true, backupState: { ...backup, pending: true, retryAt: 123 } });
	expect(screen.getByTestId('matrix-logout-warning')).toBeVisible();
	expect(screen.getByText('Federation_Matrix_Backup_stale')).toBeVisible();
	expect(screen.queryByText('Federation_Matrix_Logout_offline')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-backup-status')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-logout-verified')).not.toBeInTheDocument();
});

it('explains history loss instead of suggesting setup on the only pending device', () => {
	show({ ...account, recoveryEnabled: false, hasBackupKey: false, devices: [{ ...account.devices[0], status: 'pending' }] });
	expect(screen.getByText('Federation_Matrix_Recovery_unavailable')).toBeVisible();
	expect(screen.queryByText('E2E_room_recovery_off')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-logout-other-device')).not.toBeInTheDocument();
});
