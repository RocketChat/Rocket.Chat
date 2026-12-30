import type { E2ESession } from '@rocket.chat/ddp-client/e2ee';
import { Emitter } from '@rocket.chat/emitter';
import { imperativeModal } from '@rocket.chat/ui-client';

import * as banners from '../banners';
import { dispatchToastMessage } from '../toast';
import { createPasswordPrompts } from './passwordPrompts';

const mockCloseOwnModal = jest.fn();

jest.mock('@rocket.chat/ui-client', () => ({
	...jest.requireActual('@rocket.chat/ui-client'),
	imperativeModal: { open: jest.fn(() => ({ close: mockCloseOwnModal })), close: jest.fn() },
}));

jest.mock('../../../lib/i18n', () => ({
	t: (key: string) => key,
}));

jest.mock('../toast', () => ({
	dispatchToastMessage: jest.fn(),
}));

jest.mock('../banners', () => ({
	closeById: jest.fn(),
	open: jest.fn(),
}));

const setup = (session: Partial<E2ESession> = {}) => {
	const fake = Object.assign(new Emitter(), {
		canUnlock: () => true,
		isReady: () => false,
		needsPasswordForNewKey: () => false,
		unlock: jest.fn().mockResolvedValue(true),
		getPasswordToSave: async () => 'random password',
		confirmPasswordSaved: jest.fn(),
		...session,
	});
	return { session: fake, ...createPasswordPrompts(fake as unknown as E2ESession) };
};

const nothingToSave = async () => null;

const getModalProps = () => (imperativeModal.open as jest.Mock).mock.calls.at(-1)?.[0].props;
const clickBanner = () => (banners.open as jest.Mock).mock.calls.at(-1)?.[0].action();

beforeEach(() => jest.clearAllMocks());

describe('entering the password', () => {
	it('shows a banner that opens the modal when the session needs the password', () => {
		const { session } = setup();

		session.emit('ENTER_PASSWORD');
		expect(banners.open).toHaveBeenCalledWith(expect.objectContaining({ id: 'e2e' }));
		expect(imperativeModal.open).not.toHaveBeenCalled();

		clickBanner();
		expect(imperativeModal.open).toHaveBeenCalledTimes(1);
	});

	it('keeps the E2EE alert open when the modal header close button is used', () => {
		setup().openEnterPasswordModal();

		getModalProps().onClose();

		expect(imperativeModal.close).toHaveBeenCalledTimes(1);
		expect(banners.closeById).not.toHaveBeenCalled();
	});

	it('dismisses the E2EE alert when the user explicitly cancels entering the password', () => {
		setup().openEnterPasswordModal();

		getModalProps().onCancel();

		expect(dispatchToastMessage).toHaveBeenCalledWith({ type: 'info', message: 'End_To_End_Encryption_Not_Enabled' });
		expect(imperativeModal.close).toHaveBeenCalledTimes(1);
		expect(banners.closeById).toHaveBeenCalledWith('e2e');
	});

	it('dismisses the E2EE alert after the password is entered successfully', async () => {
		const { session, openEnterPasswordModal } = setup();
		openEnterPasswordModal();

		await getModalProps().onConfirm('password');

		expect(session.unlock).toHaveBeenCalledWith('password');
		expect(dispatchToastMessage).toHaveBeenCalledWith({ type: 'success', message: 'E2E_encryption_enabled' });
		expect(imperativeModal.close).toHaveBeenCalledTimes(1);
		expect(banners.closeById).toHaveBeenCalledWith('e2e');
	});

	it('leaves the modal open and tells it when the password is wrong', async () => {
		setup({ unlock: jest.fn().mockRejectedValue(new Error('wrong password')) }).openEnterPasswordModal();

		await expect(getModalProps().onConfirm('password')).rejects.toThrow('wrong password');

		expect(imperativeModal.close).not.toHaveBeenCalled();
		expect(dispatchToastMessage).not.toHaveBeenCalled();
	});

	it('only closes the modal when the session ended meanwhile', async () => {
		setup({ unlock: jest.fn().mockResolvedValue(false) }).openEnterPasswordModal();

		await getModalProps().onConfirm('password');

		expect(imperativeModal.close).toHaveBeenCalledTimes(1);
		expect(dispatchToastMessage).not.toHaveBeenCalled();
		expect(banners.closeById).not.toHaveBeenCalled();
	});

	it('opens nothing when there is no key to unlock', () => {
		setup({ canUnlock: () => false }).openEnterPasswordModal();

		expect(imperativeModal.open).not.toHaveBeenCalled();
	});
});

describe('entering the password again, to get a key of a new type', () => {
	it('shows a banner that the user can close when the session is ready without the key', () => {
		setup({ isReady: () => true, needsPasswordForNewKey: () => true }).askPasswordForNewKey();

		clickBanner();
		getModalProps().onCancel();

		expect(banners.open).toHaveBeenCalledWith(expect.not.objectContaining({ closable: false }));
		expect(banners.closeById).toHaveBeenCalledWith('e2e');
		expect(dispatchToastMessage).not.toHaveBeenCalled();
	});

	it('tells that it failed and keeps the banner when the password did not bring the key', async () => {
		setup({ isReady: () => true, needsPasswordForNewKey: () => true }).openEnterPasswordModal();

		await getModalProps().onConfirm('password');

		expect(dispatchToastMessage).toHaveBeenCalledTimes(1);
		expect(dispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: 'E2EE_new_key_failed' });
		expect(imperativeModal.close).toHaveBeenCalledTimes(1);
		expect(banners.open).toHaveBeenCalledWith(expect.objectContaining({ id: 'e2e' }));
		expect(banners.closeById).not.toHaveBeenCalled();
	});

	it('shows nothing when the session has the key', () => {
		setup().askPasswordForNewKey();

		expect(banners.open).not.toHaveBeenCalled();
	});
});

describe('saving the password', () => {
	it('shows the generated password and confirms it to the session', async () => {
		const { session } = setup();

		session.emit('SAVE_PASSWORD');
		await clickBanner();
		expect(getModalProps().randomPassword).toBe('random password');
		await getModalProps().onConfirm();

		expect(session.confirmPasswordSaved).toHaveBeenCalledTimes(1);
		expect(banners.closeById).toHaveBeenCalledWith('e2e');
		expect(mockCloseOwnModal).toHaveBeenCalledTimes(1);
		expect(imperativeModal.close).not.toHaveBeenCalled();
	});

	it('keeps asking when the password could not be confirmed', async () => {
		const error = new Error('storage');
		const { openSavePasswordModal } = setup({ confirmPasswordSaved: jest.fn().mockRejectedValue(error) });
		await openSavePasswordModal();

		await getModalProps().onConfirm();

		expect(dispatchToastMessage).toHaveBeenCalledTimes(1);
		expect(dispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: error });
		expect(mockCloseOwnModal).not.toHaveBeenCalled();
		expect(banners.closeById).not.toHaveBeenCalled();
	});

	it('finishes the step when the password was saved in another tab', async () => {
		const { session } = setup({ getPasswordToSave: nothingToSave, getState: () => 'SAVE_PASSWORD' });

		session.emit('SAVE_PASSWORD');
		await clickBanner();

		expect(imperativeModal.open).not.toHaveBeenCalled();
		expect(session.confirmPasswordSaved).toHaveBeenCalledTimes(1);
		expect(banners.closeById).toHaveBeenCalledWith('e2e');
	});

	it('does nothing when the session ended meanwhile', async () => {
		const { session, openSavePasswordModal } = setup({ getPasswordToSave: nothingToSave, getState: () => 'DISABLED' });

		await openSavePasswordModal();

		expect(session.confirmPasswordSaved).not.toHaveBeenCalled();
	});
});

it('closes the banner when the session is disabled', () => {
	setup().session.emit('DISABLED');

	expect(banners.closeById).toHaveBeenCalledWith('e2e');
});
