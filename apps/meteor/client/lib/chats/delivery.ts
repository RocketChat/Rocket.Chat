import type { IMessage } from '@rocket.chat/core-typings';

import { e2e } from '../e2ee';
import { onClientBeforeSendMessage } from '../onClientBeforeSendMessage';
import { sdk } from '../SDKClient';
import type { MessageDelivery } from './ChatAPI';

export const messageDelivery: MessageDelivery = {
	async prepare(message) {
		const { e2e: _, ...prepared } = (await onClientBeforeSendMessage({ ...message })) as IMessage;
		return prepared;
	},
	async send(message, previewUrls) {
		const { message: sent } = await sdk.rest.post('/v1/chat.sendMessage', { message, previewUrls });
		return sent;
	},
	getFileEncryption: (rid) => e2e.getInstanceToSend(rid),
	async confirmFile(rid, fileId, message) {
		await sdk.rest.post(`/v1/rooms.mediaConfirm/${rid}/${fileId}`, message);
	},
};
