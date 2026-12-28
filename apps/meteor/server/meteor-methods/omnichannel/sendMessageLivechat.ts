import { ClientSafeError } from '@rocket.chat/core-services';
import type { IMessage } from '@rocket.chat/core-typings';
import { OmnichannelSourceType } from '@rocket.chat/core-typings';
import { LivechatVisitors } from '@rocket.chat/models';

import type { ILivechatMessage } from '../../lib/omnichannel/localTypes';
import { sendMessage } from '../../lib/omnichannel/messages';
import { settings } from '../../settings';

interface ILivechatMessageAgent {
	agentId: string;
	username: string;
}

interface ISendMessageLivechat {
	message: ILivechatMessage;
	agent?: ILivechatMessageAgent;
	guestHistoryWriteLeaseHeld?: boolean;
}

export const sendMessageLivechat = async ({
	message: { token, _id, rid, msg, file, files, attachments },
	agent,
	guestHistoryWriteLeaseHeld = false,
}: ISendMessageLivechat): Promise<Partial<IMessage> & { newRoom: boolean; showConnecting: boolean }> => {
	// No projection: the guest is forwarded into the message-sending pipeline, which expects a full visitor.
	const guest = await LivechatVisitors.getVisitorByToken(token);

	if (!guest) {
		throw new ClientSafeError('invalid-token');
	}

	if (settings.get('Livechat_enable_message_character_limit') && msg.length > parseInt(settings.get('Livechat_message_character_limit'))) {
		throw new ClientSafeError('message-length-exceeds-character-limit');
	}

	// oxlint-disable-next-line typescript/no-unsafe-return -- omnichannel sendMessage is untyped (spreads an any result)
	return sendMessage({
		guest,
		message: {
			_id,
			rid,
			msg,
			token,
			file,
			files,
			attachments,
		},
		agent,
		roomInfo: {
			source: {
				type: OmnichannelSourceType.API,
			},
		},
		guestHistoryWriteLeaseHeld,
	});
};
