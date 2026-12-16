import type { IEmailCreator } from '@rocket.chat/apps-engine/definition/accessors/IEmailCreator';
import type { IEmail } from '@rocket.chat/apps-engine/definition/email';

import type { HostClient } from '../../host';

export class EmailCreator implements IEmailCreator {
	constructor(private readonly host: HostClient) {}

	public async send(email: IEmail): Promise<void> {
		await this.host.request('email.sendEmail', { email });
	}
}
