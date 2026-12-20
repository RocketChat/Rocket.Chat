import type { IMessage } from '@rocket.chat/core-typings';
import { isQuoteAttachment } from '@rocket.chat/core-typings';
import { toPlainText } from '@rocket.chat/message-parser';
import type { TFunction } from 'i18next';

import { shortnameToUnicode } from '../../../../lib/emoji-native/shortnameToUnicode';
import { filterMarkdown } from '../../../../lib/markdown/parser/filtered/filtered';
import { emoji } from '../../emoji/lib';

// Resolves against the client emoji registry so a custom emoji keeps precedence over a native one with the same shortname
const transformCustomEmoji = (key: string): string | undefined => {
	if (emoji.list[key]?.emojiPackage === 'emojiCustom') {
		return key;
	}
};

export const normalizeMessagePreview = (message: IMessage, t: TFunction): string | undefined => {
	const hasQuote = message.attachments?.some(isQuoteAttachment);

	if (message.msg) {
		const text = message.md
			? shortnameToUnicode(toPlainText(message.md), transformCustomEmoji)
			: filterMarkdown(shortnameToUnicode(message.msg, transformCustomEmoji));

		if (text.trim() || !hasQuote) {
			return text;
		}
	}

	if (message.attachments) {
		const attachment = message.attachments.find((attachment) => attachment.title || attachment.description);

		if (attachment?.description) {
			return attachment.description;
		}

		if (attachment?.title) {
			return attachment.title;
		}

		return t(message.msg && hasQuote ? 'Forwarded_message' : 'Sent_an_attachment');
	}
};
