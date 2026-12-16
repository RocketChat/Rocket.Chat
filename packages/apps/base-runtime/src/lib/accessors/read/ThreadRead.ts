import type { IThreadRead } from '@rocket.chat/apps-engine/definition/accessors/IThreadRead';
import type { IMessage } from '@rocket.chat/apps-engine/definition/messages';

import type { HostClient } from '../../host';

export class ThreadRead implements IThreadRead {
	constructor(private readonly host: HostClient) {}

	public async getThreadById(id: string): Promise<Array<IMessage> | undefined> {
		const messages = await this.host.request('thread.getById', { messageId: id });

		return messages ?? undefined;
	}
}
