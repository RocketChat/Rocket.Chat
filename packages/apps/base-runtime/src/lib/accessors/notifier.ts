import type { IMessageBuilder, INotifier } from '@rocket.chat/apps-engine/definition/accessors';
import type { ITypingOptions } from '@rocket.chat/apps-engine/definition/accessors/INotifier';
import { TypingScope } from '@rocket.chat/apps-engine/definition/accessors/INotifier';
import type { IMessage } from '@rocket.chat/apps-engine/definition/messages';
import type { IRoom } from '@rocket.chat/apps-engine/definition/rooms';
import type { IUser } from '@rocket.chat/apps-engine/definition/users';

import { bridgeCall } from '../bridges/bridgeCall';
import { createHostClient } from '../host';
import type * as Messenger from '../messenger';
import { MessageBuilder } from './builders/MessageBuilder';

export class Notifier implements INotifier {
	private readonly senderFn: typeof Messenger.sendRequest;

	private readonly host = createHostClient((request) => this.senderFn(request));

	constructor(senderFn: typeof Messenger.sendRequest) {
		this.senderFn = senderFn;
	}

	public async notifyUser(user: IUser, message: IMessage): Promise<void> {
		if (!message.sender?.id) {
			const appUser = await this.getAppUser();

			message.sender = appUser as IUser;
		}

		await this.host.request('message.notifyUser', { user, message });
	}

	public async notifyRoom(room: IRoom, message: IMessage): Promise<void> {
		if (!message.sender?.id) {
			const appUser = await this.getAppUser();

			message.sender = appUser as IUser;
		}

		await this.host.request('message.notifyRoom', { room, message });
	}

	public async typing(options: ITypingOptions): Promise<() => Promise<void>> {
		options.scope = options.scope || TypingScope.Room;

		if (!options.username) {
			const appUser = await this.getAppUser();
			options.username = appUser?.name || '';
		}

		await this.host.request('message.typing', { options: { ...options, isTyping: true } });

		return async () => {
			await this.host.request('message.typing', { options: { ...options, isTyping: false } });
		};
	}

	public getMessageBuilder(): IMessageBuilder {
		return new MessageBuilder();
	}

	private async getAppUser(): Promise<IUser | undefined> {
		return bridgeCall<IUser | undefined>(this.senderFn, 'getUserBridge', 'doGetAppUser', 'APP_ID');
	}
}
