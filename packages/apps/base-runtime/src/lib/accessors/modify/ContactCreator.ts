import type { IContactCreator } from '@rocket.chat/apps-engine/definition/accessors/IContactCreator';
import type { ILivechatContact } from '@rocket.chat/apps-engine/definition/livechat';

import type { HostClient } from '../../host';

export class ContactCreator implements IContactCreator {
	constructor(private readonly host: HostClient) {}

	public verifyContact(verifyContactChannelParams: {
		contactId: string;
		field: string;
		value: string;
		visitorId: string;
		roomId: string;
	}): Promise<void> {
		return this.host.request('contact.verifyContact', { verifyContactChannelParams });
	}

	public addContactEmail(contactId: ILivechatContact['_id'], email: string): Promise<ILivechatContact> {
		return this.host.request('contact.addContactEmail', { contactId, email });
	}
}
