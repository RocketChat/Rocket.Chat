import { readMatrixDeviceStatus, startMatrix, type MatrixDeviceList } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { MatrixStream } from '@rocket.chat/e2ee-matrix/MatrixStream';
import { markMatrixUse } from '@rocket.chat/e2ee-matrix/MatrixUse';
import { onMatrixWake } from '@rocket.chat/e2ee-matrix/MatrixWake';
import { recoveryTasks } from '@rocket.chat/ui-e2ee/recovery/recoveryTasks';
import { useMatrixRecoveryStatus } from '@rocket.chat/ui-e2ee/recovery/useMatrixRecoveryStatus';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type PropsWithChildren } from 'react';

import { withMatrixClient } from '../../../../lib/e2ee/tests/withMatrixClient';
import { useE2EEncryption } from './useE2EEncryption';

const streams = new Map<string, () => void>();
const subscribe = (key: string, callback: () => void) => {
	streams.set(key, callback);
	return () => streams.delete(key);
};
let userId: string | undefined;
let connected: boolean;
let enabled: boolean;
let encrypted = true;

jest.mock('../../../../lib/e2ee/matrixHost', () => ({}));
jest.mock('@rocket.chat/ui-contexts', () => ({
	useUserId: () => userId,
	useUser: () => undefined,
	useToastMessageDispatch: () => jest.fn(),
	useStream: (stream: string) => stream === 'notify-user' && subscribe,
	useConnectionStatus: () => ({ connected }),
	useSetting: (name: string, fallback: unknown) => (name === 'Federation_Service_Join_Encrypted_Rooms' ? encrypted : fallback),
	useLayout: () => ({ isEmbedded: false }),
	useRouter: () => ({}),
}));
jest.mock('../../../../hooks/useIsFederationEnabled', () => ({ useIsFederationEnabled: () => enabled }));
jest.mock('../../../../hooks/useStoredItem', () => ({ useStoredItem: () => 'login' }));
jest.mock('../../../../lib/sdk/storage', () => ({ STORAGE_KEYS: { LOGIN_TOKEN: 'login' } }));
jest.mock('../../../../lib/e2ee', () => ({ e2e: { closeClient: jest.fn() } }));
jest.mock('@rocket.chat/e2ee-matrix/MatrixClient', () => ({ startMatrix: jest.fn(() => jest.fn()), readMatrixDeviceStatus: jest.fn() }));
jest.mock('../../../../lib/onClientBeforeSendMessage', () => ({}));
jest.mock('../../../../lib/onClientMessageReceived', () => ({}));
jest.mock('../../../../stores', () => ({}));
jest.mock('../../../room/hooks/useE2EEState', () => ({ useE2EEState: () => 'DISABLED' }));

it('offers both recovery actions when the banner mounts before the Matrix session on a native room reload', async () => {
	userId = 'one';
	connected = true;
	enabled = true;
	const pending: MatrixDeviceList = {
		userId: '@one:rc',
		currentDeviceId: 'NEW',
		devices: [{ deviceId: 'NEW', status: 'pending', fingerprint: 'new' }],
		recoveryEnabled: true,
	};
	const device = JSON.stringify([pending.userId, pending.currentDeviceId]);
	const store = `rc-matrix:${device}`;
	markMatrixUse(store);
	const client = new QueryClient();
	const read = jest.mocked(readMatrixDeviceStatus);
	read.mockRejectedValue(new Error('Matrix session ended'));
	const { result, unmount } = renderHook(() => recoveryTasks('ENTER_PASSWORD', useMatrixRecoveryStatus(true, device).status), {
		wrapper: ({ children }: PropsWithChildren) => createElement(QueryClientProvider, { client }, withMatrixClient(children)),
	});
	try {
		await waitFor(() => expect(client.isFetching()).toBe(0));
		expect(result.current).toEqual(['enter']);
		read.mockResolvedValue(pending);
		const { unmount: endSession } = renderHook(useE2EEncryption);
		await waitFor(() => expect(result.current).toEqual(['enter', 'restore']));
		expect(read).toHaveBeenCalledTimes(1);
		endSession();
		expect(result.current).toEqual(['enter']);
	} finally {
		unmount();
		client.clear();
		localStorage.removeItem(`${store}:used`);
	}
});

it('resumes a backed-off device stream on DDP reconnect, not on ordinary room activity', async () => {
	jest.useFakeTimers();
	userId = 'one';
	connected = true;
	enabled = true;
	const drain = jest.fn(async (): Promise<'idle'> => 'idle').mockRejectedValue(new Error('offline'));
	const stream = new MatrixStream(drain);
	const off = onMatrixWake(stream.wake, stream.reconnect);
	const { rerender, unmount } = renderHook(useE2EEncryption);
	try {
		connected = false;
		rerender();
		stream.wake();
		await jest.advanceTimersByTimeAsync(65_000);
		const polls = drain.mock.calls.length;
		expect(polls).toBeGreaterThan(0);
		drain.mockResolvedValue('idle');
		streams.get('one/matrix.e2ee')?.();
		await jest.advanceTimersByTimeAsync(500);
		expect(drain).toHaveBeenCalledTimes(polls);
		connected = true;
		rerender();
		await jest.advanceTimersByTimeAsync(500);
		expect(drain).toHaveBeenCalledTimes(polls + 1);
		await jest.advanceTimersByTimeAsync(60_000);
		expect(drain).toHaveBeenCalledTimes(polls + 1);
	} finally {
		unmount();
		off();
		stream.close();
		jest.useRealTimers();
	}
});

it('wakes on the current user stream and reconnect, and detaches on logout or disable', () => {
	userId = 'one';
	connected = true;
	enabled = true;
	const receive = jest.fn();
	const off = onMatrixWake(receive);
	try {
		const { rerender, unmount } = renderHook(useE2EEncryption);
		expect(startMatrix).toHaveBeenLastCalledWith(true);
		expect(receive).not.toHaveBeenCalled();
		streams.get('one/matrix.e2ee')?.();
		expect(receive).toHaveBeenCalledTimes(1);
		connected = false;
		rerender();
		connected = true;
		rerender();
		rerender();
		expect(receive).toHaveBeenCalledTimes(2);
		userId = undefined;
		rerender();
		expect(streams.size).toBe(0);
		userId = 'two';
		rerender();
		streams.get('two/matrix.e2ee')?.();
		expect(receive).toHaveBeenCalledTimes(3);
		enabled = false;
		rerender();
		expect(streams.size).toBe(0);
		enabled = true;
		encrypted = false;
		rerender();
		expect(startMatrix).toHaveBeenLastCalledWith(false);
		expect(streams.size).toBe(0);
		encrypted = true;
		rerender();
		unmount();
		expect(streams.size).toBe(0);
	} finally {
		off();
	}
});
