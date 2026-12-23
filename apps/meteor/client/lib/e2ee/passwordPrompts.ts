import type { E2ESession } from '@rocket.chat/ddp-client/e2ee';
import { imperativeModal } from '@rocket.chat/ui-client';

import { t } from '../../../lib/i18n';
import EnterE2EPasswordModal from '../../views/e2e/EnterE2EPasswordModal';
import SaveE2EPasswordModal from '../../views/e2e/SaveE2EPasswordModal';
import { getStoredItem, STORAGE_KEYS, subscribeStoredItem } from '../sdk/storage';
import { dispatchToastMessage } from '../toast';

/** Asks the user for the encryption password, or to save a new one, when the session needs it. */
export const createPasswordPrompts = (session: E2ESession) => {
	let closeOpenModal: (() => void) | undefined;

	const openModal = (open: (close: () => void) => { close: () => void }) => {
		const close = () => {
			if (closeOpenModal !== close) {
				return;
			}
			closeOpenModal = undefined;
			modal.close();
		};
		const modal = open(close);
		closeOpenModal = close;
	};

	const getEnterPasswordProps = (onClose: () => void, onDone: () => void) => ({
		onClose,
		onCancel: () => {
			dispatchToastMessage({ type: 'info', message: t('End_To_End_Encryption_Not_Enabled') });
			onClose();
		},
		onConfirm: async (password: string, signal: AbortSignal) => {
			if (!(await session.unlock(password, signal))) {
				return;
			}

			dispatchToastMessage({ type: 'success', message: t('E2E_encryption_enabled') });
			onDone();
		},
	});

	const getSavePasswordProps = (randomPassword: string, onClose: () => void, onDone: () => void) => ({
		randomPassword,
		onClose,
		onCancel: onClose,
		onConfirm: async () => {
			try {
				// Another tab, or a newer session, can have replaced the password on screen.
				if (session.getState() !== 'SAVE_PASSWORD' || (await session.getPasswordToSave()) !== randomPassword) {
					return;
				}
				await session.confirmPasswordSaved();
			} catch (error) {
				dispatchToastMessage({ type: 'error', message: error });
				return;
			}

			dispatchToastMessage({ type: 'success', message: t('E2E_encryption_enabled') });
			onDone();
		},
	});

	const openEnterPasswordModal = () => {
		if (!session.canUnlock()) {
			return;
		}

		openModal((close) => imperativeModal.open({ component: EnterE2EPasswordModal, props: getEnterPasswordProps(close, close) }));
	};

	const openSavePasswordModal = async () => {
		const randomPassword = await session.getPasswordToSave();
		if (!randomPassword || session.getState() !== 'SAVE_PASSWORD') {
			return;
		}

		openModal((close) =>
			imperativeModal.open({ component: SaveE2EPasswordModal, props: getSavePasswordProps(randomPassword, close, close) }),
		);
	};

	session.on('SAVE_PASSWORD', () => {
		// Saving it in one tab counts for all of them, but a logout removes the keys too and must not enable encryption.
		const unsubscribe = subscribeStoredItem(() => {
			if (getStoredItem(STORAGE_KEYS.E2EE_RANDOM_PASSWORD) || !getStoredItem(STORAGE_KEYS.E2EE_PRIVATE_KEY)) {
				return;
			}
			unsubscribe();
			void session.confirmPasswordSaved();
			closeOpenModal?.();
		});
		session.once('E2E_STATE_CHANGED', unsubscribe);
	});

	session.on('DISABLED', () => closeOpenModal?.());

	return { getEnterPasswordProps, getSavePasswordProps, openEnterPasswordModal, openSavePasswordModal };
};
