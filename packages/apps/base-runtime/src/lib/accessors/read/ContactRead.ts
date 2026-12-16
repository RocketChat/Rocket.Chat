import type { IContactRead } from '@rocket.chat/apps-engine/definition/accessors/IContactRead';
import type { ILivechatContact } from '@rocket.chat/apps-engine/definition/livechat';

import type { HostClient } from '../../host';

export class ContactRead implements IContactRead {
	constructor(private readonly host: HostClient) {}

	public getById(contactId: ILivechatContact['_id']): Promise<ILivechatContact | null> {
		return this.host.request('contact.getById', { contactId }) as Promise<ILivechatContact | null>;
	}
}
