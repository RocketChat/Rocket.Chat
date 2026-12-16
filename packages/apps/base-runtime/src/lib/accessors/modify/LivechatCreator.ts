import { randomBytes } from 'node:crypto';

import type { ILivechatCreator } from '@rocket.chat/apps-engine/definition/accessors';
import type { IExtraRoomParams } from '@rocket.chat/apps-engine/definition/accessors/ILivechatCreator';
import type { ILivechatRoom } from '@rocket.chat/apps-engine/definition/livechat/ILivechatRoom';
import type {
	IVisitorExternalIdentifier,
	IVisitor,
	ResolveVisitorContactData,
} from '@rocket.chat/apps-engine/definition/livechat/IVisitor';
import type { IUser } from '@rocket.chat/apps-engine/definition/users';

import type { HostClient } from '../../host';

export class LivechatCreator implements ILivechatCreator {
	constructor(private readonly host: HostClient) {}

	public resolveVisitor(externalId: IVisitorExternalIdentifier, contactData?: ResolveVisitorContactData): Promise<IVisitor | undefined> {
		return this.host.request('livechat.resolveVisitor', { externalId, contactData });
	}

	public createRoom(visitor: IVisitor, agent: IUser, extraParams?: IExtraRoomParams): Promise<ILivechatRoom> {
		return this.host.request('livechat.createRoom', { visitor, agent, extraParams });
	}

	/**
	 * @deprecated Use `createAndReturnVisitor` instead.
	 */
	public createVisitor(visitor: IVisitor): Promise<string> {
		return this.host.request('livechat.createVisitor', { visitor });
	}

	public createAndReturnVisitor(visitor: IVisitor): Promise<IVisitor | undefined> {
		return this.host.request('livechat.createAndReturnVisitor', { visitor });
	}

	public createToken(): string {
		return randomBytes(16).toString('hex'); // Ensures 128 bits of entropy
	}
}
