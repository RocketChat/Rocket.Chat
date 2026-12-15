import type { IMessageRead } from '@rocket.chat/apps-engine/definition/accessors';
import type { IMessage } from '@rocket.chat/apps-engine/definition/messages';
import type { IRoom } from '@rocket.chat/apps-engine/definition/rooms';
import type { IUser } from '@rocket.chat/apps-engine/definition/users';

import type { HostClient } from '../../host';

export class MessageRead implements IMessageRead {
	constructor(private readonly host: HostClient) {}

	public getById(id: string): Promise<IMessage> {
		return this.host.request('message.getById', { messageId: id });
	}

	public async getSenderUser(messageId: string): Promise<IUser> {
		const msg = await this.host.request('message.getById', { messageId });

		if (!msg) {
			return undefined;
		}

		return msg.sender;
	}

	public async getRoom(messageId: string): Promise<IRoom> {
		const msg = await this.host.request('message.getById', { messageId });

		if (!msg) {
			return undefined;
		}

		return msg.room;
	}
}
