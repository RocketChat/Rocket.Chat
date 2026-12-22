import type { IMessage, IRoom } from '@rocket.chat/core-typings';
import type { ComposerServerInteraction } from '@rocket.chat/ui-contexts';
import { useEffect } from 'react';

import type { ChatAPI } from '../../../../lib/chats/ChatAPI';

export const useComposerServerInteractions = (chat: ChatAPI, { rid, tmid }: { rid: IRoom['_id']; tmid?: IMessage['_id'] }) => {
	useEffect(() => {
		const apply = async (interaction: ComposerServerInteraction) => {
			if (interaction.rid !== rid || interaction.tmid !== tmid) {
				return;
			}

			if (chat.currentEditingMessage.getMID()) {
				return;
			}

			if (interaction.type === 'composer.quote') {
				const message = await chat.data.getMessageByID(interaction.mid);
				await chat.composer?.quoteMessage(message);
				return;
			}

			if (interaction.mode === 'append') {
				chat.composer?.setCursorToEnd();
				chat.composer?.insertText(interaction.text);
				return;
			}

			await chat.composer?.replyWith(interaction.text);
		};

		const listener = (interaction: ComposerServerInteraction) => {
			apply(interaction).catch(console.error);
		};

		chat.ActionManager.on('composer', listener);
		return () => chat.ActionManager.off('composer', listener);
	}, [chat, rid, tmid]);
};
