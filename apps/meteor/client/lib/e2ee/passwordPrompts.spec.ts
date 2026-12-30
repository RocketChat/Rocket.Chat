import type { E2ESession } from '@rocket.chat/ddp-client/e2ee';
import { Emitter } from '@rocket.chat/emitter';
import { imperativeModal } from '@rocket.chat/ui-client';

import { removeStoredItem, setStoredItem, STORAGE_KEYS } from '../sdk/storage';
import { dispatchToastMessage } from '../toast';
import { createPasswordPrompts } from './passwordPrompts';

const mockCloseModal = jest.fn();

jest.mock('@rocket.chat/ui-client', () => ({
	...jest.requireActual('@rocket.chat/ui-client'),
	imperativeModal: { open: jest.fn(() => ({ close: mockCloseModal })) },
}));

jest.mock('../../../lib/i18n', () => ({ t: (key: string) => key }));

jest.mock('../toast', () => ({ dispatchToastMessage: jest.fn() }));

const setup = (state: string, overrides: Partial<E2ESession> = {}) => {
	const session = Object.assign(new Emitter(), {
		getState: () => state,
		canUnlock: () => true,
		unlock: jest.fn().mockResolvedValue(true),
		getPasswordToSave: async () => 'random password',
		confirmPasswordSaved: jest.fn(async () => undefined),
		...overrides,
	});
	return { session, ...createPasswordPrompts(session as unknown as E2ESession) };
};

const getModalProps = () => jest.mocked(imperativeModal.open).mock.lastCall?.[0].props as any;
const { signal } = new AbortController();

beforeEach(() => {
	jest.clearAllMocks();
	localStorage.clear();
});

describe('entering the password', () => {
	it('closes the modal once the session is unlocked', async () => {
		const { session, openEnterPasswordModal } = setup('ENTER_PASSWORD');
		openEnterPasswordModal();

		await getModalProps().onConfirm('password', signal);

		expect(session.unlock).toHaveBeenCalledWith('password', signal);
		expect(dispatchToastMessage).toHaveBeenCalledWith({ type: 'success', message: 'E2E_encryption_enabled' });
		expect(mockCloseModal).toHaveBeenCalledTimes(1);
	});

	it('tells the user that encryption stays off after an explicit cancel', () => {
		setup('ENTER_PASSWORD').openEnterPasswordModal();

		getModalProps().onCancel();

		expect(dispatchToastMessage).toHaveBeenCalledWith({ type: 'info', message: 'End_To_End_Encryption_Not_Enabled' });
		expect(mockCloseModal).toHaveBeenCalledTimes(1);
	});

	it('leaves the modal open and tells it when the password is wrong', async () => {
		setup('ENTER_PASSWORD', { unlock: jest.fn().mockRejectedValue(new Error('wrong password')) }).openEnterPasswordModal();

		await expect(getModalProps().onConfirm('password', signal)).rejects.toThrow('wrong password');

		expect(mockCloseModal).not.toHaveBeenCalled();
		expect(dispatchToastMessage).not.toHaveBeenCalled();
	});

	it('closes the modal when the session ends', () => {
		const { session, openEnterPasswordModal } = setup('ENTER_PASSWORD');
		openEnterPasswordModal();

		session.emit('DISABLED');

		expect(mockCloseModal).toHaveBeenCalledTimes(1);
	});

	it('opens nothing when there is no key to unlock', () => {
		setup('ENTER_PASSWORD', { canUnlock: () => false }).openEnterPasswordModal();

		expect(imperativeModal.open).not.toHaveBeenCalled();
	});
});

describe('saving the password', () => {
	it('shows the generated password and confirms it to the session', async () => {
		const { session, openSavePasswordModal } = setup('SAVE_PASSWORD');
		await openSavePasswordModal();
		expect(getModalProps().randomPassword).toBe('random password');

		await getModalProps().onConfirm();

		expect(session.confirmPasswordSaved).toHaveBeenCalledTimes(1);
		expect(mockCloseModal).toHaveBeenCalledTimes(1);
	});

	it('does not confirm a password that was replaced while it was on screen', async () => {
		const { session, getSavePasswordProps } = setup('SAVE_PASSWORD');
		const onDone = jest.fn();

		await getSavePasswordProps('old password', jest.fn(), onDone).onConfirm();

		expect(session.confirmPasswordSaved).not.toHaveBeenCalled();
		expect(onDone).not.toHaveBeenCalled();
	});

	it('keeps asking when the password could not be confirmed', async () => {
		const error = new Error('storage');
		const { openSavePasswordModal } = setup('SAVE_PASSWORD', { confirmPasswordSaved: jest.fn().mockRejectedValue(error) });
		await openSavePasswordModal();

		await getModalProps().onConfirm();

		expect(dispatchToastMessage).toHaveBeenCalledTimes(1);
		expect(dispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: error });
		expect(mockCloseModal).not.toHaveBeenCalled();
	});

	it('opens nothing when there is no password to save', async () => {
		await setup('READY').openSavePasswordModal();

		expect(imperativeModal.open).not.toHaveBeenCalled();
	});

	it.each([
		['confirms it when another tab saved it', true, 1],
		['does not confirm it on a logout, which removes the keys too', false, 0],
	])('%s', async (_, keepsKeys, confirmations) => {
		setStoredItem(STORAGE_KEYS.E2EE_RANDOM_PASSWORD, 'random password');
		if (keepsKeys) setStoredItem(STORAGE_KEYS.E2EE_PRIVATE_KEY, 'key');
		const { session, openSavePasswordModal } = setup('SAVE_PASSWORD');
		session.emit('SAVE_PASSWORD');
		await openSavePasswordModal();

		removeStoredItem(STORAGE_KEYS.E2EE_RANDOM_PASSWORD);

		expect(session.confirmPasswordSaved).toHaveBeenCalledTimes(confirmations);
		expect(mockCloseModal).toHaveBeenCalledTimes(confirmations);
	});
});
