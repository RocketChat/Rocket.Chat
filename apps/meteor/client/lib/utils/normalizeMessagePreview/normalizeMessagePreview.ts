import type { IMessage } from '@rocket.chat/core-typings';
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
	if (message.msg) {
		if (message.md) {
			// toPlainText already resolves native emoji to unicode from AST nodes.
			// shortnameToUnicode only needed if shortcodes remain (custom emoji or rare AST gaps).
			const text = toPlainText(message.md);
			return text.includes(':') ? shortnameToUnicode(text, transformCustomEmoji) : text;
		}
		return filterMarkdown(shortnameToUnicode(message.msg, transformCustomEmoji));
	}

	if (message.attachments) {
		const attachment = message.attachments.find((attachment) => attachment.title || attachment.description);

		if (attachment?.description) {
			return attachment.description;
		}

		if (attachment?.title) {
			return attachment.title;
		}

		return t('Sent_an_attachment');
	}
};
