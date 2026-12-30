import { resolveMatrixRoom } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { renderHook, waitFor } from '@testing-library/react';

import FakeRoomProvider from '../../../tests/mocks/client/FakeRoomProvider';
import { createFakeMessage, createFakeRoom } from '../../../tests/mocks/data';
import { downloadJsonAs } from '../../lib/download';
import { Messages } from '../../stores';
import { useDownloadExportMutation } from '../../views/room/contextualBar/ExportMessages/useDownloadExportMutation';
import { useExportMessagesRoomAction } from './useExportMessagesRoomAction';
import { useRocketSearchRoomAction } from './useRocketSearchRoomAction';

jest.mock('../../lib/download', () => ({ downloadJsonAs: jest.fn() }));
jest.mock('@rocket.chat/e2ee-matrix/MatrixClient', () => ({ resolveMatrixRoom: jest.fn() }));

const federation = { mrid: '!room:rc.test', origin: 'rc.test', version: 1, encryption: { algorithm: 'm.megolm.v1.aes-sha2' } };

it.each(['p', 'd'] as const)('does not offer remote search or export in a Matrix %s; native tools stay available', (t) => {
	const tools = (matrix: boolean) => {
		const room = createFakeRoom({ t, encrypted: !matrix, federated: matrix, federation: matrix ? federation : undefined });
		const wrapper = mockAppRoot()
			.withJohnDoe()
			.withPermission('mail-messages')
			.wrap((children) => <FakeRoomProvider roomOverrides={room}>{children}</FakeRoomProvider>)
			.build();
		return renderHook(() => [useRocketSearchRoomAction()?.id, useExportMessagesRoomAction()?.id], { wrapper }).result.current;
	};
	expect(tools(false)).toEqual(['rocket-search', 'export-messages']);
	expect(tools(true)).toEqual([undefined, undefined]);
});

it('withholds search and export while encryption is unresolved and restores them only for a clear Matrix room', async () => {
	const wrapper = (rid: string) =>
		mockAppRoot()
			.withJohnDoe()
			.withPermission('mail-messages')
			.wrap((children) => (
				<FakeRoomProvider
					roomOverrides={{
						t: 'p',
						federated: true,
						federation: { ...federation, encryption: undefined },
						_id: rid,
					}}
				>
					{children}
				</FakeRoomProvider>
			))
			.build();
	const resolve = jest.mocked(resolveMatrixRoom);
	resolve.mockResolvedValueOnce({
		rid: 'room',
		roomId: federation.mrid,
		userId: '@me:rc.test',
		peers: ['@me:rc.test'],
		deviceId: 'HOME',
		deviceRevision: 'version',
		audience: 'audience',
		membership: 'membership',
		encryption: federation.encryption,
	});
	const useTools = () => [useRocketSearchRoomAction()?.id, useExportMessagesRoomAction()?.id];
	const { result, unmount } = renderHook(useTools, { wrapper: wrapper('room') });
	expect(result.current).toEqual([undefined, undefined]);
	await waitFor(() => expect(resolve).toHaveBeenCalled());
	expect(result.current).toEqual([undefined, undefined]);
	unmount();
	resolve.mockResolvedValueOnce(undefined);
	const { result: clear } = renderHook(useTools, { wrapper: wrapper('clear') });
	await waitFor(() => expect(clear.current).toEqual(['rocket-search', 'export-messages']));
});

it('omits decrypted Matrix records from a stale local download selection, keeping the native selection', async () => {
	const native = createFakeMessage({
		rid: 'room',
		t: 'e2e',
		e2e: 'done',
		msg: 'my native text',
		content: { algorithm: 'rc.v1.aes-sha2', ciphertext: 'native' },
	});
	const matrix = createFakeMessage({
		rid: 'room',
		t: 'e2e',
		e2e: 'done',
		msg: 'my private text',
		content: { algorithm: 'm.megolm.v1.aes-sha2', session_id: 's', ciphertext: 'private' },
	});
	Messages.state.store(native);
	Messages.state.store(matrix);
	try {
		const wrapper = mockAppRoot()
			.withJohnDoe()
			.wrap((children) => <FakeRoomProvider roomOverrides={{ _id: 'room' }}>{children}</FakeRoomProvider>)
			.build();
		const { result } = renderHook(() => useDownloadExportMutation(), { wrapper });
		result.current.mutate({ mids: [matrix._id, native._id] });
		await waitFor(() => expect(result.current.status).toEqual('success'));
		expect(jest.mocked(downloadJsonAs).mock.calls[0][0]).toMatchObject({ messages: [{ _id: native._id, msg: native.msg }] });
	} finally {
		Messages.state.delete(native._id);
		Messages.state.delete(matrix._id);
	}
});
