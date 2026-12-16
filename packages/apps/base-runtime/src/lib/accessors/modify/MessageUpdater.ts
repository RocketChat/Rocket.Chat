import type { IMessageUpdater } from '@rocket.chat/apps-engine/definition/accessors/IMessageUpdater';
import type { Reaction } from '@rocket.chat/apps-engine/definition/messages';

import type { HostClient } from '../../host';

export class MessageUpdater implements IMessageUpdater {
	constructor(private readonly host: HostClient) {}

	public async addReaction(messageId: string, userId: string, reaction: Reaction): Promise<void> {
		await this.host.request('message.addReaction', { messageId, userId, reaction });
	}

	public async removeReaction(messageId: string, userId: string, reaction: Reaction): Promise<void> {
		await this.host.request('message.removeReaction', { messageId, userId, reaction });
	}
}
