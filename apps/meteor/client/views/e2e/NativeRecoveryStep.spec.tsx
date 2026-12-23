import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { e2e } from '../../lib/e2ee';
import * as Rsa from '../../lib/e2ee/crypto/rsa';
import { Keychain } from '../../lib/e2ee/keychain';
import { getStoredItem, STORAGE_KEYS } from '../../lib/sdk/storage';
import { sdk } from '../../lib/SDKClient';
import { dispatchToastMessage } from '../../lib/toast';
import NativeRecoveryStep from './NativeRecoveryStep';

jest.mock('../../lib/getUserAvatarURL', () => ({ getUserAvatarURL: jest.fn() }));
jest.mock('../../../lib/i18n', () => ({ t: (key: string) => key }));
jest.mock('../../lib/toast', () => ({ dispatchToastMessage: jest.fn() }));
jest.mock('../../lib/sdk/ddpSdk', () => ({
	getDdpSdk: () => ({ account: { onLogout: jest.fn() }, connection: { status: 'connected', on: jest.fn() } }),
}));

const onDone = jest.fn();
const onClose = jest.fn();
const fetchKeys = jest.fn();
const post = jest.fn().mockResolvedValue(undefined);
const open = (action: 'save' | 'enter') =>
	render(<NativeRecoveryStep action={action} onClose={onClose} onDone={onDone} />, { wrapper: mockAppRoot().withJohnDoe().build() });
const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const input = () => screen.getByPlaceholderText('Please_enter_E2EE_password');
const submit = async (value: string) => {
	await userEvent.clear(input());
	await userEvent.type(input(), value);
	await click('Enable_encryption');
};

let keys: { public_key: string; private_key: string };
let privateKey: string;

beforeAll(async () => {
	const pair = await Rsa.generate();
	privateKey = JSON.stringify(await Rsa.exportPrivateKey(pair.privateKey));
	keys = {
		public_key: JSON.stringify(await Rsa.exportPublicKey(pair.publicKey)),
		private_key: JSON.stringify(await new Keychain('one').encryptKey(privateKey, 'test input')),
	};
});

beforeEach(() => {
	Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
	jest.spyOn(e2e, 'onE2EEReady').mockResolvedValue(undefined);
	jest.spyOn(sdk.rest, 'get').mockImplementation(fetchKeys);
	jest.spyOn(sdk.rest, 'post').mockImplementation(post);
	fetchKeys.mockResolvedValue(keys);
});

afterEach(() => {
	act(() => e2e.stopClient());
	Reflect.deleteProperty(window, 'isSecureContext');
	jest.restoreAllMocks();
	jest.clearAllMocks();
});

it('keeps the generated password available after cancel and confirms only the current password', async () => {
	fetchKeys.mockResolvedValueOnce({});
	await e2e.startClient('one');
	const generated = getStoredItem(STORAGE_KEYS.E2EE_RANDOM_PASSWORD);
	if (!generated) throw new Error('Expected a pending encryption password');
	const { unmount } = open('save');
	expect(screen.getByText(generated)).toBeVisible();
	await click('Do_It_Later');
	expect(onClose).toHaveBeenCalledTimes(1);
	expect(onDone).not.toHaveBeenCalled();
	expect(e2e.getState()).toBe('SAVE_PASSWORD');
	unmount();
	open('save');
	expect(screen.getByText(generated)).toBeVisible();
	await act(() => e2e.changePassword('replacement input'));
	expect(screen.getByText('replacement input')).toBeVisible();
	await click('I_Saved_My_Password');
	expect(onDone).toHaveBeenCalledTimes(1);
	expect(onDone).toHaveBeenCalledWith();
	expect(getStoredItem(STORAGE_KEYS.E2EE_RANDOM_PASSWORD)).toBeNull();
	expect(e2e.getState()).toBe('READY');
});

it('withdraws a prompt confirmed in another tab without claiming local completion', async () => {
	fetchKeys.mockResolvedValueOnce({});
	await e2e.startClient('one');
	open('save');
	expect(screen.getByRole('dialog')).toBeVisible();

	act(() => {
		window.localStorage.removeItem(STORAGE_KEYS.E2EE_RANDOM_PASSWORD);
		window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEYS.E2EE_RANDOM_PASSWORD }));
	});
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	expect(e2e.getState()).toBe('READY');
	expect(onDone).not.toHaveBeenCalled();
	expect(dispatchToastMessage).not.toHaveBeenCalled();
});

it('does not finish an unlock after the close button was pressed', async () => {
	await e2e.startClient('one');
	const decrypt = Promise.withResolvers<string>();
	const decryptKey = jest.spyOn(Keychain.prototype, 'decryptKey').mockReturnValueOnce(decrypt.promise);
	open('enter');
	await submit('test input');
	await waitFor(() => expect(decryptKey).toHaveBeenCalled());
	await click('Close');
	await act(async () => decrypt.resolve(privateKey));
	await waitFor(() => expect(screen.getByRole('button', { name: 'Enable_encryption' })).toBeEnabled());
	expect(e2e.getState()).toBe('ENTER_PASSWORD');
	expect(onDone).not.toHaveBeenCalled();
	expect(getStoredItem(STORAGE_KEYS.E2EE_PRIVATE_KEY)).toBeNull();
});

it('keeps a wrong password inline, then completes only after importing the key', async () => {
	await e2e.startClient('one');
	open('enter');
	await submit('wrong input');
	expect(await screen.findByText('Incorrect_encryption_password')).toBeVisible();
	expect(onDone).not.toHaveBeenCalled();
	expect(onClose).not.toHaveBeenCalled();
	expect(e2e.getState()).toBe('ENTER_PASSWORD');
	expect(getStoredItem(STORAGE_KEYS.E2EE_PRIVATE_KEY)).toBeNull();
	await submit('test input');
	await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
	expect(onDone).toHaveBeenCalledWith();
	expect(onClose).not.toHaveBeenCalled();
	expect(e2e.getState()).toBe('READY');
	expect(e2e.privateKey).toBeDefined();
	expect(getStoredItem(STORAGE_KEYS.E2EE_PRIVATE_KEY)).toBe(privateKey);
	expect(post).not.toHaveBeenCalled();
	expect(dispatchToastMessage).toHaveBeenCalledTimes(1);
});

it.each(['dismiss', 'logout'])('discards an in-flight unlock on %s and allows a fresh attempt', async (interruption) => {
	await e2e.startClient('one');
	const decrypt = Promise.withResolvers<string>();
	const decryptKey = jest.spyOn(Keychain.prototype, 'decryptKey').mockReturnValueOnce(decrypt.promise);
	const { unmount } = open('enter');
	await submit('test input');
	await waitFor(() => expect(decryptKey).toHaveBeenCalled());
	const passwordField = input();
	const loggedOut = interruption === 'logout';
	if (loggedOut) {
		act(() => e2e.stopClient());
	} else {
		await click('Close');
	}
	expect(screen.queryByPlaceholderText('Please_enter_E2EE_password')).toBe(loggedOut ? null : passwordField);
	expect(onClose).toHaveBeenCalledTimes(loggedOut ? 0 : 1);
	unmount();
	if (loggedOut) await e2e.startClient('one');
	open('enter');
	await act(async () => decrypt.resolve(privateKey));
	expect(input()).toHaveValue('');
	expect(getStoredItem(STORAGE_KEYS.E2EE_PRIVATE_KEY)).toBeNull();
	expect(e2e.getState()).toBe('ENTER_PASSWORD');
	expect(onDone).not.toHaveBeenCalled();
	expect(dispatchToastMessage).not.toHaveBeenCalled();
	await submit('test input');
	await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
});
