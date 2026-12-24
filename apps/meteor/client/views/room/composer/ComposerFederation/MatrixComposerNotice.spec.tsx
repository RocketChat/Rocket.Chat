import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createFakeRoom } from '../../../../../tests/mocks/data';
import type { ChatAPI } from '../../../../lib/chats/ChatAPI';
import { setMatrixNotice } from '../../../../lib/chats/matrixSendWait';
import { resolveMatrixRoom, type MatrixRoomContext } from '../../../../lib/e2ee/matrix/MatrixClient';
import { notifyPeerChange } from '../../../../lib/e2ee/matrix/MatrixPeerChanges';
import { STORAGE_KEYS } from '../../../../lib/sdk/storage';
import useVerifyMatrixPeer from '../../hooks/useUserInfoActions/actions/useVerifyMatrixPeer';
import MatrixComposerNotice from './MatrixComposerNotice';

jest.mock('../../../../lib/e2ee/matrix/MatrixClient', () => ({ resolveMatrixRoom: jest.fn() }));
jest.mock('../../hooks/useUserInfoActions/actions/useVerifyMatrixPeer', () => jest.fn());

const device = JSON.stringify(['@self:here', 'current']);
const peer = '@alice:there';
const directory = { userId: '@self:here', peers: ['@self:here', peer] } as MatrixRoomContext;
const room = createFakeRoom({
	t: 'p',
	federated: true,
	federation: { mrid: '!room:here', origin: 'here', version: 1, encryption: { algorithm: 'm.megolm.v1.aes-sha2' } },
});
const verify = jest.fn();
const submit = jest.fn();
const chat = { subscribeToComposer: () => jest.fn(), sendMessage: submit } as unknown as ChatAPI;
const show = () =>
	render(
		<MatrixComposerNotice chat={chat} room={room}>
			{(sendState) => <button disabled={!!sendState}>Submit</button>}
		</MatrixComposerNotice>,
		{
			wrapper: mockAppRoot().withJohnDoe().withTranslations('en', 'core', { Federation_Matrix_Peer_changed: 'Verify {{peer}}' }).build(),
		},
	);

beforeEach(() => {
	localStorage.setItem(STORAGE_KEYS.MATRIX_DEVICE, device);
	jest.mocked(resolveMatrixRoom).mockReset().mockResolvedValue(directory);
	jest.mocked(useVerifyMatrixPeer).mockReturnValue(verify);
});

afterEach(() => {
	setMatrixNotice(chat);
	localStorage.clear();
	jest.clearAllMocks();
});

it('checks current membership only on trust changes and names only the affected room member', async () => {
	show();
	expect(resolveMatrixRoom).not.toHaveBeenCalled();
	const other = `rc-matrix:${device}:changed:@bob:elsewhere`;
	localStorage.setItem(other, '1');
	act(() => notifyPeerChange(other));
	await waitFor(() => expect(resolveMatrixRoom).toHaveBeenCalledWith(room, 'readInfo'));
	expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	const key = `rc-matrix:${device}:changed:${peer}`;
	localStorage.setItem(key, '1');
	act(() => notifyPeerChange(key));
	expect(await screen.findByRole('alert')).toHaveTextContent(peer);
	expect(screen.getByRole('button', { name: 'Submit' })).toBeDisabled();
	await userEvent.click(screen.getByRole('button', { name: 'Federation_Matrix_Verify_again' }));
	expect(verify).toHaveBeenCalledWith(room, peer);
	localStorage.removeItem(key);
	act(() => window.dispatchEvent(new StorageEvent('storage', { key })));
	await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
	expect(screen.getByRole('button', { name: 'Submit' })).toBeEnabled();
	expect(submit).not.toHaveBeenCalled();
});

it.each(['timeout', 'recipients'] as const)(
	'explains why sending stopped after %s and lets the user review without sending',
	async (reason) => {
		show();
		act(() => setMatrixNotice(chat, { type: 'stopped', reason }));
		expect(screen.getByRole('status')).toHaveTextContent(`Federation_Matrix_Send_${reason}`);
		expect(screen.getByRole('button', { name: 'Submit' })).toBeDisabled();
		await userEvent.click(screen.getByRole('button', { name: 'Federation_Matrix_Review_draft' }));
		expect(screen.getByRole('button', { name: 'Submit' })).toBeEnabled();
		expect(submit).not.toHaveBeenCalled();
	},
);

it('rechecks the connection without resending the draft', async () => {
	show();
	act(() => setMatrixNotice(chat, { type: 'unavailable' }));
	expect(screen.getByRole('button', { name: 'Submit' })).toBeDisabled();
	await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
	await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
	expect(resolveMatrixRoom).toHaveBeenCalledWith(room, 'readInfo');
	expect(submit).not.toHaveBeenCalled();
});
