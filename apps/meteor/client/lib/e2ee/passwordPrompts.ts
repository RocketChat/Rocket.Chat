import type { E2ESession } from '@rocket.chat/ddp-client/e2ee';
import { imperativeModal } from '@rocket.chat/ui-client';

import { t } from '../../../lib/i18n';
import EnterE2EPasswordModal from '../../views/e2e/EnterE2EPasswordModal';
import SaveE2EPasswordModal from '../../views/e2e/SaveE2EPasswordModal';
import * as banners from '../banners';
import { dispatchToastMessage } from '../toast';

const BANNER_ID = 'e2e';

/** Asks the user for the encryption password, or to save a new one, when the session needs it. */
export const createPasswordPrompts = (session: E2ESession) => {
	const closeBanner = () => banners.closeById(BANNER_ID);

	const dismiss = () => {
		closeBanner();
		imperativeModal.close();
	};

	const openEnterPasswordModal = () => {
		if (!session.canUnlock()) {
			return;
		}

		imperativeModal.open({
			component: EnterE2EPasswordModal,
			props: {
				onClose: imperativeModal.close,
				onCancel: () => {
					if (!session.isReady()) {
						dispatchToastMessage({ type: 'info', message: t('End_To_End_Encryption_Not_Enabled') });
					}
					dismiss();
				},
				onConfirm: async (password) => {
					if (!(await session.unlock(password))) {
						// The banner can already belong to the next user.
						imperativeModal.close();
						return;
					}

					if (session.needsPasswordForNewKey()) {
						dispatchToastMessage({ type: 'error', message: t('E2EE_new_key_failed') });
						imperativeModal.close();
						askPasswordForNewKey();
						return;
					}

					dispatchToastMessage({ type: 'success', message: t('E2E_encryption_enabled') });
					dismiss();
				},
			},
		});
	};

	const openSavePasswordModal = async () => {
		const randomPassword = await session.getPasswordToSave();
		if (!randomPassword) {
			// The user saved it in another tab.
			if (session.getState() === 'SAVE_PASSWORD') {
				await session.confirmPasswordSaved();
				closeBanner();
			}
			return;
		}

		const modal = imperativeModal.open({
			component: SaveE2EPasswordModal,
			props: {
				randomPassword,
				onClose: imperativeModal.close,
				onCancel: dismiss,
				onConfirm: async () => {
					try {
						await session.confirmPasswordSaved();
					} catch (error) {
						dispatchToastMessage({ type: 'error', message: error });
						return;
					}

					dispatchToastMessage({ type: 'success', message: t('E2E_encryption_enabled') });
					closeBanner();
					// The user can have opened another modal meanwhile.
					modal.close();
				},
			},
		});
	};

	const askPasswordForNewKey = () => {
		if (!session.needsPasswordForNewKey()) {
			return;
		}

		banners.open({
			id: BANNER_ID,
			title: () => t('Enter_your_E2E_password'),
			html: () => t('Click_here_to_enter_your_password_for_new_protection'),
			modifiers: ['large'],
			icon: 'key',
			action: openEnterPasswordModal,
		});
	};

	session.on('ENTER_PASSWORD', () =>
		banners.open({
			id: BANNER_ID,
			title: () => t('Enter_your_E2E_password'),
			html: () => t('Click_here_to_enter_your_password'),
			modifiers: ['large'],
			closable: false,
			icon: 'key',
			action: openEnterPasswordModal,
		}),
	);

	session.on('SAVE_PASSWORD', () =>
		banners.open({
			id: BANNER_ID,
			title: () => t('Save_your_new_E2EE_password'),
			html: () => t('Click_here_to_view_and_save_your_new_E2EE_password'),
			modifiers: ['large'],
			closable: false,
			icon: 'key',
			action: openSavePasswordModal,
		}),
	);

	session.on('DISABLED', closeBanner);

	return { askPasswordForNewKey, openEnterPasswordModal, openSavePasswordModal };
};
