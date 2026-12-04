import type { IMessage } from '@rocket.chat/core-typings';

import type { IAppsMessage, IAppsMesssageRaw } from '../AppsEngine';

export interface IAppMessagesConverter {
	convertById(messageId: IMessage['_id']): Promise<IAppsMessage | undefined>;
	convertMessage(message: undefined | null): Promise<undefined>;
	convertMessage(message: IMessage, cacheKey?: object): Promise<IAppsMessage>;
	convertMessage(message: IMessage | undefined | null, cacheKey?: object): Promise<IAppsMessage | undefined>;
	convertAppMessage(message: undefined | null): Promise<undefined>;
	convertAppMessage(message: IAppsMessage): Promise<IMessage | undefined>;
	convertAppMessage(message: Partial<IAppsMessage>, isPartial: true): Promise<Partial<IMessage>>;
	convertAppMessage(message: IAppsMessage, isPartial: boolean): Promise<Partial<IMessage>>;
	convertAppMessage(message: IAppsMessage | undefined | null): Promise<IMessage | undefined>;
	convertMessageRaw(message: IMessage): Promise<IAppsMesssageRaw>;
	convertMessageRaw(message: IMessage | undefined | null): Promise<IAppsMesssageRaw | undefined>;
}
