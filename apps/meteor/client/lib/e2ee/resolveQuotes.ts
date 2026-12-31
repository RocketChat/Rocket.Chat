import type { IMessage, Serialized } from '@rocket.chat/core-typings';
import type { E2EDependencies } from '@rocket.chat/ddp-client/e2ee';

import { createQuoteAttachment } from '../../../lib/createQuoteAttachment';
import { getMessageUrlRegex } from '../../../lib/getMessageUrlRegex';
import { includeLoadedMediaGroupAttachments } from '../chats/includeLoadedMediaGroupAttachments';
import { getUserAvatarURL } from '../getUserAvatarURL';
import { limitQuoteChain } from '../limitQuoteChain';
import { sdk } from '../SDKClient';
import { settings } from '../settings';
import { mapMessageFromApi } from '../utils/mapMessageFromApi';
import { createLogger } from './logger';

const log = createLogger('E2E');

// limitQuoteChain keeps one quote also when the limit is 0 or 1, so the decrypt resolves at least one level.
const getQuoteChainLimit = (): number => Math.max(1, settings.peek<number>('Message_QuoteChainLimit') ?? 2);

/** Each level is a request. */
export const resolveQuotes: NonNullable<E2EDependencies['resolveQuotes']> = async (message, { depth = getQuoteChainLimit(), decrypt }) => {
	if (!message.msg || depth <= 0) {
		return message;
	}

	const urls = message.msg.match(getMessageUrlRegex()) || [];

	const siteUrl = settings.peek<string>('Site_Url');

	await Promise.all(
		urls.map(async (url) => {
			if (siteUrl && !url.includes(siteUrl)) {
				return;
			}

			// URLs come from regex-matched message content, so they may be malformed; skip those instead of throwing
			let urlObj: URL;
			try {
				urlObj = new URL(url);
			} catch (error) {
				return;
			}

			const [msgId, ...extraMsgIds] = urlObj.searchParams.getAll('msg');

			if (!msgId || extraMsgIds.length) {
				return;
			}

			let quotedMessage: Serialized<IMessage>;
			try {
				const getQuotedMessage = await sdk.rest.get('/v1/chat.getMessage', { msgId });
				quotedMessage = getQuotedMessage?.message;
			} catch (error) {
				log.span('resolveQuotes').error('Error getting quoted message', error);
				return;
			}

			if (!quotedMessage) {
				return;
			}

			const decryptedQuoteMessage = await decrypt(mapMessageFromApi(quotedMessage), depth - 1);

			message.attachments = message.attachments || [];
			const useRealName = settings.peek('UI_Use_Real_Name');
			const quoteAttachment = createQuoteAttachment(
				includeLoadedMediaGroupAttachments(decryptedQuoteMessage),
				url,
				useRealName,
				getUserAvatarURL(decryptedQuoteMessage.u.username || '') as string,
			);

			message.attachments.push(limitQuoteChain(quoteAttachment, getQuoteChainLimit()));
		}),
	);

	return message;
};
