import type { E2EEState } from '@rocket.chat/ddp-client/e2ee';
import type { MatrixDeviceList } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { RecoveryStatus } from '@rocket.chat/ui-e2ee/recovery/recoveryTasks';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { STORAGE_KEYS, setStoredItem, removeStoredItem } from '../../lib/sdk/storage';
import BannerRegion from '../banners/BannerRegion';

const mockActive: MatrixDeviceList = {
	userId: '@john:rc',
	currentDeviceId: '1',
	primaryDeviceId: '1',
	devices: [{ deviceId: '1', status: 'active', fingerprint: 'one' }],
	recoveryEnabled: false,
};
const mockComplete = {
	...mockActive,
	recoveryEnabled: true,
	hasBackupKey: true,
	backupVersion: '1',
	backupState: { backedUp: 2, total: 2, pending: false },
};
let mockStatus: RecoveryStatus;
let mockOffline: boolean;
let mockUnconfirmed: boolean;
let mockAfterSave: MatrixDeviceList;
let mockNative: E2EEState;
const mockNotify = jest.fn();
const mockRefresh = jest.fn();

jest.mock('../../lib/banners', () => ({ firstSubscription: [() => () => undefined, () => undefined] }));
jest.mock('../banners/hooks/useUserBanners', () => ({ useUserBanners: () => undefined }));
jest.mock('../room/hooks/useE2EEState', () => ({ useE2EEState: () => mockNative }));
jest.mock('@rocket.chat/ui-e2ee/recovery/useMatrixRecoveryStatus', () => ({
	useMatrixRecoveryStatus: (enabled: boolean) => ({ status: enabled ? mockStatus : undefined, offline: mockOffline, refresh: mockRefresh }),
}));
jest.mock('@rocket.chat/ui-e2ee/recovery/matrixKeyConfirmation', () => ({ hasUnconfirmedKey: () => mockUnconfirmed }));

type Step = { action: string; onDone: () => void; onClose: () => void };
jest.mock('./NativeRecoveryStep', () => ({
	__esModule: true,
	default: ({ action, onDone, onClose }: Step) => (
		<>
			<button
				onClick={() => {
					mockNative = 'READY';
					onDone();
				}}
			>
				confirm {action}
			</button>
			<button onClick={onClose}>cancel native</button>
		</>
	),
}));
jest.mock('@rocket.chat/ui-e2ee/recovery/MatrixRecoveryStep', () => ({
	__esModule: true,
	default: ({ action, onDone, onClose }: Step) => (
		<>
			<button
				onClick={() => {
					mockStatus = mockAfterSave;
					onDone();
				}}
			>
				confirm {action}
			</button>
			<button onClick={onClose}>cancel Matrix</button>
		</>
	),
}));

const root = (native = true, federation = true, encrypted = true, access = true) => {
	const builder = mockAppRoot()
		.withJohnDoe()
		.withTranslations('en', 'core', {
			Message_recovery_steps_remaining_one: '{{count}} step remaining',
			Message_recovery_steps_remaining_other: '{{count}} steps remaining',
		})
		.withToastMessageDispatch(mockNotify)
		.withSetting('E2E_Enable', native)
		.withSetting('Federation_Service_Enabled', federation)
		.withSetting('Federation_Service_Join_Encrypted_Rooms', encrypted);
	if (access) builder.withPermission('access-federation');
	return builder.build();
};

const button = (name: string) => screen.findByRole('button', { name });
const click = async (name: string) => userEvent.click(await button(name));
const review = 'Message_recovery_finish_setup';
const save = 'Message_recovery_view_password';
const setup = 'Message_recovery_create_key';
const native = 'Message_recovery_native_encryption';
const matrix = 'Message_recovery_matrix_encryption';
const openChecklist = async () => {
	await click(review);
	return within(await screen.findByRole('dialog', { name: 'Message_recovery_encryption_setup' }));
};
const startSetup = async () => {
	await openChecklist();
	await click(setup);
};

beforeEach(() => {
	mockNative = 'SAVE_PASSWORD';
	mockStatus = mockActive;
	mockAfterSave = mockComplete;
	mockOffline = false;
	mockUnconfirmed = false;
	mockNotify.mockReset();
	setStoredItem(STORAGE_KEYS.MATRIX_DEVICE, JSON.stringify(['@john:rc', '1']));
	setStoredItem(STORAGE_KEYS.LOGIN_TOKEN, 'test-login');
});
afterEach(() => {
	removeStoredItem(STORAGE_KEYS.MATRIX_DEVICE);
	removeStoredItem(STORAGE_KEYS.LOGIN_TOKEN);
});

it.each([
	[false, true, true],
	[true, false, true],
	[true, true, false],
])('offers only the native password without federation, encrypted rooms or access (%s %s %s)', async (fed, encrypted, access) => {
	render(<BannerRegion />, { wrapper: root(true, fed, encrypted, access) });
	await openChecklist();
	expect(screen.queryByText(matrix)).not.toBeInTheDocument();
	expect(screen.getByText(native)).toBeVisible();
	await click(save);
	expect(await button('confirm save')).toBeVisible();
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('prioritizes missing Matrix device keys without blocking the native password task', async () => {
	mockStatus = 'local-keys-missing';
	render(<BannerRegion />, { wrapper: root() });
	expect(await screen.findByText('Federation_Matrix_Local_keys_missing')).toBeVisible();
	await click(review);
	const dialog = within(await screen.findByRole('dialog'));
	expect(dialog.getByText('Federation_Matrix_Local_keys_missing')).toBeVisible();
	expect(dialog.getByRole('button', { name: 'Federation_Matrix_Devices' })).toBeEnabled();
	expect(dialog.queryByText('Message_recovery_create_key')).not.toBeInTheDocument();
	await click('Message_recovery_view_password');
	expect(await button('confirm save')).toBeVisible();
});

it('opens a single Matrix step from the checklist, even if a disabled native client still reports ready', async () => {
	mockNative = 'READY';
	render(<BannerRegion />, { wrapper: root(false) });
	const banner = within(screen.getByTestId('message-recovery-banner'));
	expect(banner.getByText('Message_recovery_banner')).toBeVisible();
	expect(banner.getByText('1 step remaining')).toBeVisible();
	const dialog = await openChecklist();
	expect(dialog.queryByText(native)).not.toBeInTheDocument();
	expect(dialog.getByText(matrix)).toBeVisible();
	expect(screen.queryByText('confirm setup')).not.toBeInTheDocument();
	await click(setup);
	expect(await button('confirm setup')).toBeVisible();
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it.each<[RecoveryStatus]>([
	[undefined],
	[{ ...mockActive, devices: [] }],
	[{ ...mockActive, recoveryEnabled: undefined }],
	[{ ...mockComplete, backupState: undefined }],
])('offers native recovery without guessing the state of an unused or unconfirmed Matrix device: %j', async (status) => {
	mockStatus = status;
	mockNative = 'ENTER_PASSWORD';
	render(<BannerRegion />, { wrapper: root() });
	const dialog = await openChecklist();
	expect(dialog.queryByText(matrix)).not.toBeInTheDocument();
	expect(dialog.queryByText('Completed')).not.toBeInTheDocument();
	await click('Enter_your_E2E_password');
	expect(await button('confirm enter')).toBeVisible();
});

it('counts only the native task when a confirmed Matrix backup is complete and withdraws the completion if it becomes stale', async () => {
	mockStatus = mockComplete;
	const view = render(<BannerRegion />, { wrapper: root() });
	expect(screen.getByText('1 step remaining')).toBeVisible();
	const dialog = await openChecklist();
	const row = within(dialog.getByRole('group', { name: matrix }));
	expect(row.getByText('Completed')).toBeVisible();
	expect(row.getByText('Federation_Matrix_Backup_complete')).toBeVisible();
	expect(row.queryByRole('button')).not.toBeInTheDocument();
	mockStatus = { ...mockComplete, backupStale: true };
	view.rerender(<BannerRegion />);
	expect(dialog.queryByText('Completed')).not.toBeInTheDocument();
	expect(dialog.getByRole('button', { name: 'Message_recovery_restore' })).toBeVisible();
	expect(dialog.getByText('Federation_Matrix_Backup_stale')).toBeVisible();
	await click('Message_recovery_later');
	expect(screen.getByText('2 steps remaining')).toBeVisible();
});

it('keeps the native task when a confirmed key needs a backup retry and when Matrix goes offline', async () => {
	mockAfterSave = { ...mockComplete, backupState: { backedUp: 1, total: 2, pending: true, retryAt: 123 } };
	const view = render(<BannerRegion />, { wrapper: root() });
	await startSetup();
	await click('confirm setup');
	const dialog = within(await screen.findByRole('dialog'));
	expect(dialog.getByRole('button', { name: 'Federation_Matrix_Logout_retry' })).toBeVisible();
	expect(dialog.getAllByRole('group', { name: matrix })).toHaveLength(1);
	expect(dialog.queryByText('Completed')).not.toBeInTheDocument();
	mockOffline = true;
	view.rerender(<BannerRegion />);
	expect(dialog.queryByText(matrix)).not.toBeInTheDocument();
	expect(dialog.getByRole('button', { name: save })).toBeVisible();
});

it('does not present an interrupted key confirmation as a completed backup', async () => {
	mockStatus = mockComplete;
	mockUnconfirmed = true;
	render(<BannerRegion />, { wrapper: root() });
	const dialog = await openChecklist();
	expect(dialog.getByText('Federation_Matrix_Recovery_key_not_saved')).toBeVisible();
	expect(dialog.queryByText('Completed')).not.toBeInTheDocument();
	expect(dialog.getByRole('button', { name: 'Federation_Matrix_Recovery_open' })).toBeEnabled();
});

const other = { deviceId: '2', fingerprint: 'two', status: 'active' } as const;
const pending = { deviceId: '1', fingerprint: 'one', status: 'pending' } as const;

it.each<[MatrixDeviceList, string, string, string]>([
	[{ ...mockActive, devices: [pending, other] }, 'Federation_Matrix_Access_verify', 'Federation_Matrix_Recovery_approval_only', 'verify'],
	[{ ...mockComplete, devices: [pending, other] }, 'Message_recovery_restore', 'Message_recovery_restore_hint', 'restore'],
	[
		{ ...mockActive, devices: [...mockActive.devices, other], canSign: false },
		'Message_recovery_request',
		'Message_recovery_request_hint',
		'request',
	],
	[
		{ ...mockComplete, backupState: { backedUp: 1, total: 2, pending: false } },
		'Federation_Matrix_Logout_retry',
		'Message_recovery_backup_hint',
		'backup',
	],
])('pairs native readiness with the correct Matrix action for %j', async (status, action, hint, step) => {
	mockStatus = status;
	mockNative = 'READY';
	render(<BannerRegion />, { wrapper: root() });
	expect(screen.getByText('1 step remaining')).toBeVisible();
	const dialog = await openChecklist();
	const ready = within(dialog.getByRole('group', { name: native }));
	expect(ready.getByText('Completed')).toBeVisible();
	expect(ready.getByText('Message_recovery_native_unlocked')).toBeVisible();
	expect(ready.queryByText('Saved')).not.toBeInTheDocument();
	expect(dialog.getByText(hint)).toBeVisible();
	await click(action);
	expect(await button(`confirm ${step}`)).toBeVisible();
});

it('does not label a loading native client as ready, or show anything once both providers are ready', async () => {
	mockNative = 'LOADING_KEYS';
	const view = render(<BannerRegion />, { wrapper: root() });
	const dialog = await openChecklist();
	expect(dialog.queryByText(native)).not.toBeInTheDocument();
	mockNative = 'READY';
	mockStatus = mockComplete;
	view.rerender(<BannerRegion />);
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	expect(screen.queryByTestId('message-recovery-banner')).not.toBeInTheDocument();
});

it.each(['native', 'Matrix'])('completes both tasks in either order, starting with %s', async (first) => {
	render(<BannerRegion />, { wrapper: root() });
	const nativeFirst = first === 'native';
	expect(screen.getAllByRole('button')).toHaveLength(1);
	expect(screen.getByText('2 steps remaining')).toBeVisible();
	const dialog = await openChecklist();
	expect(dialog.getByText(native)).toBeVisible();
	expect(dialog.getByText(matrix)).toBeVisible();
	await click(nativeFirst ? save : setup);
	await click(nativeFirst ? 'confirm save' : 'confirm setup');
	const resumed = within(await screen.findByRole('dialog'));
	expect(resumed.getByText('Completed')).toBeVisible();
	expect(resumed.getByText('1 step remaining')).toBeVisible();
	await click(nativeFirst ? setup : save);
	await click(nativeFirst ? 'confirm setup' : 'confirm save');
	await click('Back_to_chat');
	expect(screen.queryByTestId('message-recovery-banner')).not.toBeInTheDocument();
});

it('keeps unsaved work on dismissal but skips completed tasks on reopen', async () => {
	render(<BannerRegion />, { wrapper: root() });
	await click(review);
	await click('Message_recovery_view_password');
	await click('cancel native');
	await click(review);
	await click('Message_recovery_view_password');
	await click('confirm save');
	await click('Message_recovery_later');
	const dialog = await openChecklist();
	expect(dialog.queryByRole('button', { name: save })).not.toBeInTheDocument();
	expect(dialog.getByText('Message_recovery_native_unlocked')).toBeVisible();
	await click(setup);
	expect(await button('confirm setup')).toBeVisible();
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('shows progress after key confirmation and only announces a finished backup once', async () => {
	mockAfterSave = { ...mockComplete, backupState: { pending: true, backedUp: 1, total: 2 } };
	const view = render(<BannerRegion />, { wrapper: root(false) });
	await startSetup();
	await click('confirm setup');
	expect(await screen.findByText('Federation_Matrix_Backup_pending')).toBeVisible();
	expect(screen.queryByText('Completed')).not.toBeInTheDocument();
	expect(screen.queryByText('Message_recovery_finished')).not.toBeInTheDocument();
	expect(mockNotify).not.toHaveBeenCalled();
	await click('Back_to_chat');
	mockStatus = mockComplete;
	view.rerender(<BannerRegion />);
	expect(mockNotify).toHaveBeenCalledWith({ type: 'success', message: 'Federation_Matrix_Backup_complete' });
	view.rerender(<BannerRegion />);
	expect(mockNotify).toHaveBeenCalledTimes(1);
});

it('does not let a stale setup read offer the same key twice on confirmation', async () => {
	mockAfterSave = mockActive;
	const view = render(<BannerRegion />, { wrapper: root(false) });
	await startSetup();
	await click('confirm setup');
	expect(screen.queryByText(setup)).not.toBeInTheDocument();
	expect(screen.queryByText('Completed')).not.toBeInTheDocument();
	expect(mockNotify).not.toHaveBeenCalled();
	await click('Back_to_chat');
	expect(screen.queryByTestId('message-recovery-banner')).not.toBeInTheDocument();
	mockStatus = mockComplete;
	view.rerender(<BannerRegion />);
	expect(mockNotify).toHaveBeenCalledTimes(1);
});

it('withdraws an open step if the selected Matrix login is replaced', async () => {
	render(<BannerRegion />, { wrapper: root(false) });
	await startSetup();
	expect(await button('confirm setup')).toBeVisible();
	act(() => setStoredItem(STORAGE_KEYS.MATRIX_DEVICE, JSON.stringify(['@john:rc', 'replacement'])));
	expect(screen.queryByText('confirm setup')).not.toBeInTheDocument();
	expect(mockNotify).not.toHaveBeenCalled();
});

it('withdraws an open step when its login ends', async () => {
	const view = render(<BannerRegion />, { wrapper: root(false) });
	await startSetup();
	expect(await button('confirm setup')).toBeVisible();
	act(() => removeStoredItem(STORAGE_KEYS.LOGIN_TOKEN));
	view.rerender(<BannerRegion />);
	expect(screen.queryByText('confirm setup')).not.toBeInTheDocument();
});

it('does not offer work for disabled providers or unknown inventory', () => {
	const view = render(<BannerRegion />, { wrapper: root(false, false) });
	expect(screen.queryByRole('button')).not.toBeInTheDocument();
	view.unmount();
	mockStatus = undefined;
	render(<BannerRegion />, { wrapper: root(false) });
	expect(screen.queryByRole('button')).not.toBeInTheDocument();
});

it('does not present a completed checklist when remaining inventory goes offline', async () => {
	const view = render(<BannerRegion />, { wrapper: root() });
	await click(review);
	await click('Message_recovery_view_password');
	await click('confirm save');
	mockOffline = true;
	view.rerender(<BannerRegion />);
	expect(screen.queryByText('Message_recovery_finished')).not.toBeInTheDocument();
	expect(screen.queryByText('Message_recovery_create_key')).not.toBeInTheDocument();
	mockOffline = false;
	view.rerender(<BannerRegion />);
	expect(await button(review)).toBeVisible();
});

it('withdraws a native step that was completed on another tab without claiming local completion', async () => {
	const view = render(<BannerRegion />, { wrapper: root() });
	await click(review);
	await click('Message_recovery_view_password');
	expect(await button('confirm save')).toBeVisible();
	mockNative = 'READY';
	view.rerender(<BannerRegion />);
	expect(screen.queryByText('confirm save')).not.toBeInTheDocument();
	expect(await button(review)).toBeVisible();
});

it('never creates a key using stale offline state', async () => {
	mockOffline = true;
	render(<BannerRegion />, { wrapper: root() });
	const dialog = await openChecklist();
	expect(dialog.queryByText(matrix)).not.toBeInTheDocument();
	await click(save);
	expect(await button('confirm save')).toBeVisible();
});
