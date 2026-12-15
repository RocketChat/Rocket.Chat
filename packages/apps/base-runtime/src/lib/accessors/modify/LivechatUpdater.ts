import type { ILivechatUpdater } from '@rocket.chat/apps-engine/definition/accessors';
import type {
	ILivechatRoom,
	ILivechatTransferData,
	IVisitor,
	IVisitorExternalIdentifier,
} from '@rocket.chat/apps-engine/definition/livechat';
import type { IUser } from '@rocket.chat/apps-engine/definition/users';

import type { HostClient } from '../../host';

export class LivechatUpdater implements ILivechatUpdater {
	constructor(private readonly host: HostClient) {}

	public transferVisitor(visitor: IVisitor, transferData: ILivechatTransferData): Promise<boolean> {
		return this.host.request('livechat.transferVisitor', { visitor, transferData });
	}

	public closeRoom(room: ILivechatRoom, comment: string, closer?: IUser): Promise<boolean> {
		return this.host.request('livechat.closeRoom', { room, comment, closer });
	}

	public setCustomFields(token: IVisitor['token'], key: string, value: string, overwrite: boolean): Promise<boolean> {
		return this.host.request('livechat.setCustomFields', { data: { token, key, value, overwrite } }).then((result) => result > 0);
	}

	public updateVisitorExternalId(visitorId: string, externalId: Omit<IVisitorExternalIdentifier, 'appId'>): Promise<IVisitor | undefined> {
		return this.host.request('livechat.updateVisitorExternalId', { visitorId, externalId });
	}
}
