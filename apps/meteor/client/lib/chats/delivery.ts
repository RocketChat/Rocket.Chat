import type { IMessage } from '@rocket.chat/core-typings';

import { e2eeEngines } from '../e2ee';
import { onClientBeforeSendMessage } from '../onClientBeforeSendMessage';
import type { MessageDelivery } from './ChatAPI';
import type { ChatServices } from './ChatServices';

export const createMessageDelivery = ({ callEndpoint, t }: Pick<ChatServices, 'callEndpoint' | 't'>): MessageDelivery => ({
	assertCanSend(rid) {
		if (!e2eeEngines.canSend(rid)) {
			throw new Error(t('E2E_unsupported_room_encryption'));
		}
	},
	async prepare(message) {
		const { e2e: _, ...prepared } = (await onClientBeforeSendMessage({ ...message })) as IMessage;
		// While E2EE is off the chain does not encrypt, and the room may have loaded only now.
		if (!e2eeEngines.accepts(prepared)) {
			throw new Error(t('E2E_unsupported_room_encryption'));
		}
		return prepared;
	},
	async send(message, previewUrls) {
		const { message: sent } = await callEndpoint({
			method: 'POST',
			pathPattern: '/v1/chat.sendMessage',
			keys: undefined,
			params: { message, previewUrls },
		});
		return sent;
	},
	getFileEncryption: (rid) => e2eeEngines.getInstanceToSend(rid),
	async confirmFile(rid, fileId, message) {
		await callEndpoint<'POST', '/v1/rooms.mediaConfirm/:rid/:fileId'>({
			method: 'POST',
			pathPattern: '/v1/rooms.mediaConfirm/:rid/:fileId',
			keys: { rid, fileId },
			params: message,
		});
	},
});
