import type { IMessage } from '@rocket.chat/core-typings';
import { isE2EEMessage } from '@rocket.chat/core-typings';
import { useSafely } from '@rocket.chat/fuselage-hooks';
import { useE2EE } from '@rocket.chat/ui-contexts';
import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { isMatrixEncryptedMessage } from '../../../../../../lib/isMatrixEncryptedMessage';
import { onClientMessageReceived } from '../../../../../lib/onClientMessageReceived';

export const useDecryptedMessage = (message: IMessage): string => {
	const { t } = useTranslation();
	const { decryptMessage } = useE2EE();
	const [decryptedMessage, setDecryptedMessage] = useSafely(useState(t('E2E_message_encrypted_placeholder')));

	useEffect(() => {
		if (!isE2EEMessage(message)) {
			return;
		}

		if (isMatrixEncryptedMessage(message)) {
			let active = true;
			setDecryptedMessage(t('E2E_message_encrypted_placeholder'));
			void onClientMessageReceived(message).then((result) => {
				if (active && result.e2e === 'done') setDecryptedMessage(result.msg || t('Message_with_attachment'));
			});
			return () => {
				active = false;
			};
		}

		decryptMessage(message).then((decryptedMsg) => {
			if (decryptedMsg.msg) {
				setDecryptedMessage(decryptedMsg.msg);
			}

			if (decryptedMsg.attachments && decryptedMsg.attachments?.length > 0) {
				if (decryptedMsg.attachments[0].description) {
					setDecryptedMessage(decryptedMsg.attachments[0].description);
				} else {
					setDecryptedMessage(t('Message_with_attachment'));
				}
			}
		});
	}, [message, t, decryptMessage, setDecryptedMessage]);

	return isE2EEMessage(message) ? decryptedMessage : message.msg;
};
