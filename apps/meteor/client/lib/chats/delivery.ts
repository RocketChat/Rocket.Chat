import type { IMessage } from '@rocket.chat/core-typings';

import { t } from '../../../lib/i18n';
import { e2eeEngines } from '../e2ee';
import { onClientBeforeSendMessage } from '../onClientBeforeSendMessage';
import { sdk } from '../SDKClient';
import type { MessageDelivery } from './ChatAPI';
import { sendMatrixDraft } from './flows/sendMatrixDraft';
import { stageMatrixFiles } from './flows/stageMatrixFiles';

export const messageDelivery: MessageDelivery = {
	submitDraft: sendMatrixDraft,
	stageFiles: stageMatrixFiles,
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
		const { message: sent } = await sdk.rest.post('/v1/chat.sendMessage', { message, previewUrls });
		return sent;
	},
	getFileEncryption: (rid) => e2eeEngines.getInstanceToSend(rid),
	async confirmFile(rid, fileId, message) {
		await sdk.rest.post(`/v1/rooms.mediaConfirm/${rid}/${fileId}`, message);
	},
};
