import type { IE2EEMessage, IMessage, Serialized } from '@rocket.chat/core-typings';
import { isE2EEMessage } from '@rocket.chat/core-typings';

import { createQuoteAttachment } from '../../../lib/createQuoteAttachment';
import { getMessageUrlRegex } from '../../../lib/getMessageUrlRegex';
import { getUserAvatarURL } from '../getUserAvatarURL';
import { limitQuoteChain } from '../limitQuoteChain';
import { getDdpSdk } from '../sdk/ddpSdk';
import { sdk } from '../SDKClient';
import { settings } from '../settings';
import { mapMessageFromApi } from '../utils/mapMessageFromApi';
import { clearDecryptedFilesCache } from './clearDecryptedFilesCache';
import { clientDependencies } from './clientDependencies';
import { E2ESession, type DecryptSource } from './E2ESession';
import { createLogger } from './logger';
import { createPasswordPrompts } from './passwordPrompts';

const log = createLogger('E2E');

// limitQuoteChain keeps one quote also when the limit is 0 or 1, so the decrypt resolves at least one level.
const getQuoteChainLimit = (): number => Math.max(1, settings.peek<number>('Message_QuoteChainLimit') ?? 2);

/** The session of the web client, which also resolves the quotes of the decrypted messages. */
class E2E extends E2ESession {
	override async startClient(userId: string): Promise<void> {
		if (!isSecureContext) {
			throw new Error('E2E encryption can only be enabled in secure contexts (HTTPS)');
		}

		return super.startClient(userId);
	}

	/** `quoteDepth` is how many levels of quoted message links the decrypt follows. Each level is a request. */
	async decryptMessage(
		message: IMessage | IE2EEMessage,
		{ quoteDepth = getQuoteChainLimit(), source = 'message' }: { quoteDepth?: number; source?: DecryptSource } = {},
	): Promise<IMessage> {
		// A deleted message arrives as an update that turns it into a system message.
		if (message.t === 'rm') {
			this.emit('MESSAGE_DELETED', message);
			return message;
		}

		if (!isE2EEMessage(message) || message.e2e === 'done') {
			return message;
		}

		const finishDecrypt = this.startDecrypt(source);
		const e2eRoom = await this.getInstanceByRoomId(message.rid);

		if (!e2eRoom) {
			return message;
		}

		const decryptedMessage = (await e2eRoom.decryptMessage(message)) as IE2EEMessage;

		const decryptedMessageWithQuote = quoteDepth > 0 ? await this.parseQuoteAttachment(decryptedMessage, quoteDepth) : decryptedMessage;

		finishDecrypt(decryptedMessageWithQuote, message);

		return decryptedMessageWithQuote;
	}

	async parseQuoteAttachment(message: IE2EEMessage, quoteDepth = getQuoteChainLimit()): Promise<IE2EEMessage> {
		if (!message?.msg || quoteDepth <= 0) {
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

				// skip if the msg param is missing, empty, or duplicated
				if (!msgId || extraMsgIds.length) {
					return;
				}

				let quotedMessage: Serialized<IMessage>;
				try {
					const getQuotedMessage = await sdk.rest.get('/v1/chat.getMessage', { msgId });
					quotedMessage = getQuotedMessage?.message;
				} catch (error) {
					log.span('parseQuoteAttachment').error('Error getting quoted message', error);
					return;
				}

				if (!quotedMessage) {
					return;
				}

				const decryptedQuoteMessage = await this.decryptMessage(mapMessageFromApi(quotedMessage), { quoteDepth: quoteDepth - 1 });

				message.attachments = message.attachments || [];
				const useRealName = settings.peek('UI_Use_Real_Name');
				const quoteAttachment = createQuoteAttachment(
					decryptedQuoteMessage,
					url,
					useRealName,
					getUserAvatarURL(decryptedQuoteMessage.u.username || '') as string,
				);

				message.attachments.push(limitQuoteChain(quoteAttachment, getQuoteChainLimit()));
			}),
		);

		return message;
	}
}

export const e2e = new E2E(clientDependencies);

export const e2ePasswordPrompts = createPasswordPrompts(e2e);

window.__rocketChatE2E = e2e;

getDdpSdk().account.onLogout(() => {
	void e2e.stopClient();
	void clearDecryptedFilesCache();
});
