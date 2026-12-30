import {
	listMatrixDevices,
	readMatrixDeviceStatus,
	recoverMatrixDevice,
	resetMatrixIdentity,
	setupMatrixRecovery,
	verifyMatrixIdentity,
} from '@rocket.chat/e2ee-matrix/MatrixClient';
import { hasMatrixUse } from '@rocket.chat/e2ee-matrix/MatrixUse';
import { wakeMatrix } from '@rocket.chat/e2ee-matrix/MatrixWake';
import { mockAppRoot } from '@rocket.chat/mock-providers';

import '../../lib/e2ee/matrixHost';
import { useMatrixSessionUserId } from '@rocket.chat/ui-e2ee/recovery/useMatrixRecoveryStatus';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createFakeRoom, createFakeUser } from '../../../tests/mocks/data';
import { withMatrixClient } from '../../lib/e2ee/tests/withMatrixClient';
import { removeStoredItem, setStoredItem, STORAGE_KEYS } from '../../lib/sdk/storage';
import MatrixRecoveryPrompt from './MatrixRecoveryPrompt';

jest.mock('@rocket.chat/e2ee-matrix/MatrixClient', () => ({
	listMatrixDevices: jest.fn(),
	readMatrixDeviceStatus: jest.fn(),
	recoverMatrixDevice: jest.fn(),
	resetMatrixIdentity: jest.fn(),
	setupMatrixRecovery: jest.fn(),
	verifyMatrixIdentity: jest.fn(),
	MatrixDeviceRevokedError: class extends Error {},
}));

const active = {
	userId: '@john:rc.test',
	currentDeviceId: 'ONE',
	devices: [{ deviceId: 'ONE', fingerprint: 'one', status: 'active' as const }],
};

const pendingDevice = { ...active.devices[0], status: 'pending' as const };
const sibling = { ...active.devices[0], deviceId: 'TWO', displayName: 'Chrome on macOS' };
const locked = { ...active, devices: [pendingDevice, sibling], recoveryEnabled: true };
const button = (key: string) => screen.findByRole('button', { name: `Federation_Matrix_Access_${key}` });

beforeEach(() => {
	useMatrixSessionUserId.setState('john');
	jest.clearAllMocks();
	jest.mocked(readMatrixDeviceStatus).mockReset().mockResolvedValue(active);
	jest.mocked(listMatrixDevices).mockResolvedValue(locked);
	jest.mocked(verifyMatrixIdentity).mockResolvedValue({ phase: 'idle', devices: [sibling], verified: false });
});

const room = createFakeRoom({
	t: 'd',
	usersCount: 2,
	uids: ['john', 'mary'],
	federated: true,
	encrypted: false,
	federation: { mrid: '!room:rc.test', version: 1, origin: 'rc.test', encryption: { algorithm: 'm.megolm.v1.aes-sha2' } },
});
const login = JSON.stringify(['@john:rc.test', 'ONE']);
const laterLogin = JSON.stringify(['@john:rc.test', 'TWO']);

afterEach(() => {
	useMatrixSessionUserId.setState(undefined);
	removeStoredItem(STORAGE_KEYS.MATRIX_DEVICE);
	for (const key of [login, laterLogin]) localStorage.removeItem(`rc-matrix:${key}:used`);
});

it('marks only Matrix rooms as use and leaves recovery setup to the global checklist', async () => {
	setStoredItem(STORAGE_KEYS.MATRIX_DEVICE, login);
	const wrapper = mockAppRoot()
		.wrap(withMatrixClient)
		.withUser(createFakeUser({ _id: 'john' }))
		.build();
	const view = render(<MatrixRecoveryPrompt room={createFakeRoom({ t: 'p', encrypted: true, federated: false })} />, { wrapper });
	expect(hasMatrixUse(`rc-matrix:${login}`)).toBe(false);
	expect(readMatrixDeviceStatus).not.toHaveBeenCalled();
	view.rerender(<MatrixRecoveryPrompt room={room}>Composer</MatrixRecoveryPrompt>);
	expect(hasMatrixUse(`rc-matrix:${login}`)).toBe(true);
	await waitFor(() => expect(readMatrixDeviceStatus).toHaveBeenCalledTimes(1));
	expect(await screen.findByText('Composer')).toBeVisible();
	expect(screen.queryByTestId('matrix-recovery-prompt')).not.toBeInTheDocument();
});

it('checks the replacement login even when the previous device could enter the room', async () => {
	setStoredItem(STORAGE_KEYS.MATRIX_DEVICE, login);
	const wrapper = mockAppRoot()
		.wrap(withMatrixClient)
		.withUser(createFakeUser({ _id: 'john' }))
		.build();
	render(<MatrixRecoveryPrompt room={room}>Composer</MatrixRecoveryPrompt>, { wrapper });
	expect(await screen.findByText('Composer')).toBeVisible();
	jest.mocked(readMatrixDeviceStatus).mockResolvedValue({
		...active,
		currentDeviceId: 'TWO',
		devices: [...active.devices, { ...active.devices[0], deviceId: 'TWO', status: 'pending' }],
	});
	act(() => setStoredItem(STORAGE_KEYS.MATRIX_DEVICE, laterLogin));
	expect(await button('another')).toBeVisible();
	expect(screen.queryByText('Composer')).not.toBeInTheDocument();
	expect(hasMatrixUse(`rc-matrix:${laterLogin}`)).toBe(true);
});

it('offers approval and recovery for a confirmed pending device, then returns to the room on approval', async () => {
	setStoredItem(STORAGE_KEYS.MATRIX_DEVICE, login);
	const pending = {
		...active,
		recoveryEnabled: true,
		devices: [
			{ ...active.devices[0], status: 'pending' as const },
			{ ...active.devices[0], deviceId: 'TWO' },
		],
	};
	jest
		.mocked(readMatrixDeviceStatus)
		.mockResolvedValueOnce(pending)
		.mockResolvedValue({ ...active, recoveryEnabled: true });
	const wrapper = mockAppRoot()
		.wrap(withMatrixClient)
		.withUser(createFakeUser({ _id: 'john' }))
		.build();
	render(<MatrixRecoveryPrompt room={room}>Composer</MatrixRecoveryPrompt>, { wrapper });
	expect(await button('another')).toBeVisible();
	expect(await button('key')).toBeVisible();
	expect(screen.queryByRole('link', { name: 'Back_to_home' })).not.toBeInTheDocument();
	expect(screen.queryByText('Composer')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-recovery-prompt')).not.toBeInTheDocument();
	act(() => wakeMatrix());
	expect(await screen.findByText('Composer')).toBeVisible();
	expect(screen.queryByTestId('matrix-recovery-prompt')).not.toBeInTheDocument();
	expect(readMatrixDeviceStatus).toHaveBeenCalledTimes(2);
});

it('does not promise a backup when only approval is available and returns to chat if the approval hint is lost', async () => {
	jest.useFakeTimers();
	try {
		setStoredItem(STORAGE_KEYS.MATRIX_DEVICE, login);
		jest
			.mocked(readMatrixDeviceStatus)
			.mockResolvedValueOnce({
				...active,
				recoveryEnabled: false,
				devices: [
					{ ...active.devices[0], status: 'pending' },
					{ ...active.devices[0], deviceId: 'TWO' },
				],
			})
			.mockResolvedValue({ ...active, recoveryEnabled: true });
		const wrapper = mockAppRoot()
			.wrap(withMatrixClient)
			.withUser(createFakeUser({ _id: 'john' }))
			.build();
		render(<MatrixRecoveryPrompt room={room}>Composer</MatrixRecoveryPrompt>, { wrapper });
		expect(await button('another')).toBeVisible();
		expect(screen.queryByText('Federation_Matrix_Access_key')).not.toBeInTheDocument();
		expect(screen.queryByText('Composer')).not.toBeInTheDocument();
		await act(async () => jest.advanceTimersByTimeAsync(30_000));
		expect(screen.getByText('Composer')).toBeVisible();
		expect(readMatrixDeviceStatus).toHaveBeenCalledTimes(2);
	} finally {
		jest.useRealTimers();
	}
});

it('does not offer recovery or pretend another device can verify when neither is available', async () => {
	setStoredItem(STORAGE_KEYS.MATRIX_DEVICE, login);
	jest.mocked(readMatrixDeviceStatus).mockResolvedValueOnce({
		...active,
		devices: [{ ...active.devices[0], status: 'pending' }],
		recoveryEnabled: false,
	});
	const wrapper = mockAppRoot()
		.wrap(withMatrixClient)
		.withUser(createFakeUser({ _id: 'john' }))
		.build();
	render(<MatrixRecoveryPrompt room={room}>Composer</MatrixRecoveryPrompt>, { wrapper });
	await userEvent.click(await button('help'));
	expect(await screen.findByText('Federation_Matrix_Access_help_none')).toBeVisible();
	expect(screen.queryByText('Federation_Matrix_Access_another')).not.toBeInTheDocument();
	expect(screen.queryByText('Federation_Matrix_Access_help_device')).not.toBeInTheDocument();
	expect(screen.queryByText('Federation_Matrix_Access_key')).not.toBeInTheDocument();
	expect(screen.queryByText('Federation_Matrix_Access_find')).not.toBeInTheDocument();
	await userEvent.click(await button('no_access'));
	expect(await screen.findByText('Federation_Matrix_Reset_warning')).toBeVisible();
	expect(screen.getByRole('checkbox')).not.toBeChecked();
	expect(resetMatrixIdentity).not.toHaveBeenCalled();
});

const openRoom = () => {
	setStoredItem(STORAGE_KEYS.MATRIX_DEVICE, login);
	return render(
		<MatrixRecoveryPrompt room={room}>
			<input aria-label='Composer' />
		</MatrixRecoveryPrompt>,
		{
			wrapper: mockAppRoot()
				.wrap(withMatrixClient)
				.withUser(createFakeUser({ _id: 'john' }))
				.build(),
		},
	);
};

it('withholds the timeline during the first check, retries offline, and keeps a confirmed draft through a later outage', async () => {
	jest.mocked(readMatrixDeviceStatus).mockRejectedValueOnce(new Error('offline'));
	openRoom();
	expect(screen.queryByLabelText('Composer')).not.toBeInTheDocument();
	const retry = await screen.findByRole('button', { name: 'Retry' });
	expect(screen.getByRole('link', { name: 'Back_to_home' })).toHaveAttribute('href', '/home');
	await userEvent.click(retry);
	const input = await screen.findByLabelText('Composer');
	await userEvent.type(input, 'draft');
	jest.mocked(readMatrixDeviceStatus).mockRejectedValueOnce(new Error('offline'));
	act(() => window.dispatchEvent(new Event('online')));
	expect(input).toHaveValue('draft');
	expect(screen.getByLabelText('Composer')).toBe(input);
});

it('keeps the room gate behind help but exposes only the applicable choices until dismissal', async () => {
	jest.mocked(readMatrixDeviceStatus).mockResolvedValue({ ...locked, recoveryEnabled: false });
	openRoom();
	const help = await button('help');
	await userEvent.click(help);
	expect(await button('help_device')).toBeVisible();
	expect(await button('no_access')).toBeVisible();
	expect(screen.queryByText('Federation_Matrix_Access_find')).not.toBeInTheDocument();
	expect(screen.queryByText('Federation_Matrix_Access_lost_both')).not.toBeInTheDocument();
	expect(help).toBeInTheDocument();
	expect(screen.queryByRole('button', { name: 'Federation_Matrix_Access_help' })).not.toBeInTheDocument();
	expect(screen.queryByRole('button', { name: 'Federation_Matrix_Access_another' })).not.toBeInTheDocument();
	await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
	expect(await button('help')).toBe(help);
	expect(await button('another')).toBeVisible();
	expect(resetMatrixIdentity).not.toHaveBeenCalled();
});

it('offers a verified sibling from help and starts an in-room verification, without resetting', async () => {
	jest.mocked(readMatrixDeviceStatus).mockResolvedValue(locked);
	openRoom();
	await userEvent.click(await button('help'));
	expect(await button('find')).toBeVisible();
	expect(await button('lost_both')).toBeVisible();
	expect(screen.getByText('Federation_Matrix_Access_reset_description')).toBeVisible();
	await userEvent.click(await button('help_device'));
	await userEvent.click(await screen.findByTestId('matrix-verify-request'));
	expect(verifyMatrixIdentity).toHaveBeenCalledWith(active.userId, { type: 'request', deviceId: sibling.deviceId });
	expect(screen.queryByLabelText('Composer')).not.toBeInTheDocument();
	expect(resetMatrixIdentity).not.toHaveBeenCalled();
});

it('lets a key holder return to the room, look for the key or switch to a verified device without submitting', async () => {
	jest.mocked(readMatrixDeviceStatus).mockResolvedValue(locked);
	openRoom();
	await userEvent.click(await button('key'));
	await userEvent.type(await screen.findByTestId('matrix-recovery-input'), 'unfinished');
	await userEvent.click(screen.getByRole('button', { name: 'Back' }));
	await userEvent.click(await button('key'));
	expect(await screen.findByTestId('matrix-recovery-input')).toHaveValue('');
	await userEvent.click(await button('find'));
	expect(await screen.findByText('Federation_Matrix_Access_find_hint')).toBeVisible();
	await userEvent.click(screen.getByRole('button', { name: 'Back' }));
	await userEvent.click(await button('find'));
	await userEvent.click(await button('use_device'));
	expect(await screen.findByTestId('matrix-verify-request')).toBeVisible();
	expect(recoverMatrixDevice).not.toHaveBeenCalled();
	expect(resetMatrixIdentity).not.toHaveBeenCalled();
});

it('withdraws key entry if the live device inventory no longer has a recovery method', async () => {
	jest.mocked(readMatrixDeviceStatus).mockResolvedValue(locked);
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...locked, recoveryEnabled: false });
	openRoom();
	await userEvent.click(await button('key'));
	expect(await screen.findByText('Federation_Matrix_Recovery_approval_only')).toBeVisible();
	expect(screen.queryByTestId('matrix-recovery-input')).not.toBeInTheDocument();
	expect(screen.queryByText('Federation_Matrix_Access_find')).not.toBeInTheDocument();
	expect(recoverMatrixDevice).not.toHaveBeenCalled();
});

it('guides recovery without a sibling, rejects a bad key and unlocks only after the device becomes active', async () => {
	const only = { ...locked, devices: [pendingDevice] };
	jest.mocked(readMatrixDeviceStatus).mockResolvedValue(only);
	jest.mocked(listMatrixDevices).mockResolvedValue(only);
	jest
		.mocked(recoverMatrixDevice)
		.mockRejectedValueOnce(new Error('Invalid Matrix recovery key'))
		.mockImplementationOnce(async () => {
			jest.mocked(readMatrixDeviceStatus).mockResolvedValue(active);
			jest.mocked(listMatrixDevices).mockResolvedValue({ ...active, recoveryEnabled: true, canSign: true, hasBackupKey: true });
			return 4;
		});
	openRoom();
	await userEvent.click(await button('help'));
	expect(await button('no_access')).toBeVisible();
	expect(screen.queryByText('Federation_Matrix_Access_help_device')).not.toBeInTheDocument();
	await userEvent.click(await button('find'));
	expect(await screen.findByText('Federation_Matrix_Access_find_hint')).toBeVisible();
	expect(screen.queryByText('Federation_Matrix_Access_use_device')).not.toBeInTheDocument();
	await userEvent.click(await button('found'));
	await userEvent.type(await screen.findByTestId('matrix-recovery-input'), 'wrong{enter}');
	expect(await screen.findByTestId('matrix-recovery-error')).toBeVisible();
	expect(screen.queryByLabelText('Composer')).not.toBeInTheDocument();
	await userEvent.type(await screen.findByTestId('matrix-recovery-input'), 'saved{enter}');
	expect(await screen.findByLabelText('Composer')).toBeVisible();
	expect(resetMatrixIdentity).not.toHaveBeenCalled();
});

it('requires explicit loss acknowledgement, handles cancelled reauthentication and offers recovery only after a successful reset', async () => {
	jest.mocked(readMatrixDeviceStatus).mockResolvedValue(locked);
	jest
		.mocked(resetMatrixIdentity)
		.mockRejectedValueOnce(new Error('cancelled'))
		.mockImplementationOnce(async () => {
			const fresh = { ...active, recoveryEnabled: false, canSign: true };
			jest.mocked(readMatrixDeviceStatus).mockResolvedValue(fresh);
			jest.mocked(listMatrixDevices).mockResolvedValue(fresh);
		});
	jest.mocked(setupMatrixRecovery).mockResolvedValueOnce('test key');
	openRoom();
	await userEvent.click(await button('help'));
	await userEvent.click(await button('lost_both'));
	const confirm = () => screen.findByRole('button', { name: 'Federation_Matrix_Reset_identity_confirm' });
	expect(await confirm()).toBeDisabled();
	await userEvent.click(screen.getByRole('checkbox'));
	await userEvent.click(screen.getByRole('button', { name: 'Back' }));
	expect(resetMatrixIdentity).not.toHaveBeenCalled();
	await userEvent.click(await button('lost_both'));
	expect(await confirm()).toBeDisabled();
	await userEvent.click(screen.getByRole('checkbox'));
	await userEvent.click(await confirm());
	expect(await screen.findByText('Federation_Matrix_Reset_error')).toBeVisible();
	expect(screen.queryByLabelText('Composer')).not.toBeInTheDocument();
	await userEvent.click(await button('help'));
	await userEvent.click(await button('lost_both'));
	await userEvent.click(screen.getByRole('checkbox'));
	await userEvent.click(await confirm());
	expect(await screen.findByText('Federation_Matrix_Access_ready')).toBeVisible();
	expect(setupMatrixRecovery).not.toHaveBeenCalled();
	await userEvent.click(screen.getByRole('button', { name: 'Federation_Matrix_Setup_recovery' }));
	expect(await screen.findByTestId('matrix-recovery-key')).toBeVisible();
	expect(resetMatrixIdentity).toHaveBeenCalledTimes(2);
});

it('withdraws a destructive review if a different device signs in', async () => {
	jest.mocked(readMatrixDeviceStatus).mockResolvedValue(locked);
	openRoom();
	await userEvent.click(await button('help'));
	await userEvent.click(await button('lost_both'));
	await userEvent.click(screen.getByRole('checkbox'));
	act(() => setStoredItem(STORAGE_KEYS.MATRIX_DEVICE, laterLogin));
	expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
	expect(screen.queryByLabelText('Composer')).not.toBeInTheDocument();
	expect(resetMatrixIdentity).not.toHaveBeenCalled();
});
