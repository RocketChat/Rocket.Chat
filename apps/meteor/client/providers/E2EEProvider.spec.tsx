import type { IUploadWithUser } from '@rocket.chat/core-typings';
import { Emitter } from '@rocket.chat/emitter';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { useE2EE } from '@rocket.chat/ui-contexts';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

import { useE2EERoomState } from '../views/room/hooks/useE2EERoomState';
import { useE2EEState } from '../views/room/hooks/useE2EEState';
import E2EEProvider from './E2EEProvider';

const mockEvents = new Emitter<{ user: undefined; room: undefined }>();
const mockState = { user: 'LOADING_KEYS', room: 'WAITING_KEYS' };
const mockRoom = {
	getState: () => mockState.room,
	onStateChange: (callback: () => void) => mockEvents.on('room', callback),
	resetRoomKey: jest.fn(),
	decrypt: jest.fn(),
};
const mockCanDecrypt = jest.fn();
const mockDecryptFileContent = jest.fn();
const mockPasswordPrompts = { openEnterPasswordModal: jest.fn(), openSavePasswordModal: jest.fn() };

jest.mock('../lib/e2ee', () => ({
	e2e: {
		getState: () => mockState.user,
		on: (event: string, callback: () => void) => (event === 'E2E_STATE_CHANGED' ? mockEvents.on('user', callback) : () => undefined),
		getInstanceByRoomId: async (rid: string) => (rid === 'encrypted' ? mockRoom : null),
		canDecrypt: (rid: string) => mockCanDecrypt(rid),
		decryptFileContent: (file: unknown) => mockDecryptFileContent(file),
	},
	e2ePasswordPrompts: {
		openEnterPasswordModal: () => mockPasswordPrompts.openEnterPasswordModal(),
		openSavePasswordModal: () => mockPasswordPrompts.openSavePasswordModal(),
	},
}));

const wrapper = ({ children }: { children?: ReactNode }) => <E2EEProvider>{children}</E2EEProvider>;
const renderE2EE = () => renderHook(() => useE2EE(), { wrapper }).result.current;

const file = {
	_id: 'file-id',
	rid: 'encrypted',
	name: 'hash',
	path: '/file-upload/file-id/hash',
	content: { algorithm: 'rc.v2.aes-sha2', ciphertext: 'x', kid: 'k', iv: 'i' },
} as unknown as IUploadWithUser;

describe('E2EEProvider', () => {
	beforeEach(() => {
		Object.assign(mockState, { user: 'LOADING_KEYS', room: 'WAITING_KEYS' });
		mockCanDecrypt.mockReset().mockResolvedValue(true);
		mockDecryptFileContent.mockReset();
	});

	it('gives the same object for the same room, so its readers do not subscribe again', async () => {
		const { getRoom } = renderE2EE();

		expect(await getRoom('encrypted')).toBe(await getRoom('encrypted'));
	});

	it('follows the state of the keys of the user until it unmounts', () => {
		const { result, unmount } = renderHook(() => useE2EEState(), { wrapper });
		expect(result.current).toBe('LOADING_KEYS');

		act(() => {
			mockState.user = 'READY';
			mockEvents.emit('user');
		});
		expect(result.current).toBe('READY');

		unmount();
		expect(mockEvents.has('user')).toBe(false);
	});

	it('follows the state of the room it is asked for', async () => {
		const { result, rerender, unmount } = renderHook(({ rid }) => useE2EERoomState(rid), {
			initialProps: { rid: 'encrypted' },
			wrapper: mockAppRoot()
				.wrap((children) => <E2EEProvider>{children}</E2EEProvider>)
				.build(),
		});
		await waitFor(() => expect(result.current).toBe('WAITING_KEYS'));

		act(() => {
			mockState.room = 'READY';
			mockEvents.emit('room');
		});
		expect(result.current).toBe('READY');

		rerender({ rid: 'plain' });
		expect(result.current).toBeUndefined();
		expect(mockEvents.has('room')).toBe(false);
		unmount();
	});

	it('resets the key of a room, and gives nothing when no key came out of it', async () => {
		const room = await renderE2EE().getRoom('encrypted');

		mockRoom.resetRoomKey.mockResolvedValueOnce({ e2eKey: 'key', e2eKeyId: 'key-id' });
		expect(await room?.resetKey()).toEqual({ e2eKey: 'key', e2eKeyId: 'key-id' });

		mockRoom.resetRoomKey.mockResolvedValueOnce({ e2eKey: undefined, e2eKeyId: 'key-id' });
		expect(await room?.resetKey()).toBeUndefined();
	});

	it('decrypts content with the key of the room', async () => {
		mockRoom.decrypt.mockResolvedValue({ msg: 'hello' });
		const content = { algorithm: 'rc.v1.aes-sha2', ciphertext: 'x' } as const;

		expect(await (await renderE2EE().getRoom('encrypted'))?.decryptContent(content)).toEqual({ msg: 'hello' });
		expect(mockRoom.decrypt).toHaveBeenCalledWith(content);
	});

	it('asks for the password of the user, and shows the one to be saved', () => {
		const { resolve } = renderE2EE();

		resolve('enter-password');
		expect(mockPasswordPrompts.openEnterPasswordModal).toHaveBeenCalledTimes(1);
		expect(mockPasswordPrompts.openSavePasswordModal).not.toHaveBeenCalled();

		resolve('save-password');
		expect(mockPasswordPrompts.openSavePasswordModal).toHaveBeenCalledTimes(1);
	});

	it('gives no encryption for a room that has none', async () => {
		expect(await renderE2EE().getRoom('plain')).toBeNull();
	});

	it('points a decrypted file at the path that serves it decrypted, with its key', async () => {
		mockDecryptFileContent.mockResolvedValue({ ...file, name: 'relatório.pdf', type: 'application/pdf', encryption: { iv: 'iv' } });

		const { name, path } = await renderE2EE().decryptFile(file);
		const url = new URL(path ?? '', 'https://example.com');
		const { name: keyName, ...key } = JSON.parse(atob(url.searchParams.get('key') ?? ''));

		expect(name).toBe('relatório.pdf');
		expect(url.pathname).toBe('/file-decrypt/file-upload/file-id/hash');
		expect(key).toEqual({ iv: 'iv', type: 'application/pdf' });
		expect(new TextDecoder().decode(Uint8Array.from(keyName, (char: string) => char.charCodeAt(0)))).toBe('relatório.pdf');
	});

	it('never points a file that could not be decrypted at its encrypted content', async () => {
		mockDecryptFileContent.mockResolvedValue({ ...file, msg: 'indecipherable' });

		expect((await renderE2EE().decryptFile(file)).path).toMatch(/^\/file-decrypt\//);
	});

	it('leaves a file as it came while the key of its room is missing', async () => {
		mockCanDecrypt.mockResolvedValue(false);

		expect(await renderE2EE().decryptFile(file)).toBe(file);
		expect(mockDecryptFileContent).not.toHaveBeenCalled();
	});
});
