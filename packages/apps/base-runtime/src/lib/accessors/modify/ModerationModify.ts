import type { IModerationModify } from '@rocket.chat/apps-engine/definition/accessors';
import type { IMessage } from '@rocket.chat/apps-engine/definition/messages';
import type { IUser } from '@rocket.chat/apps-engine/definition/users';

import type { HostClient } from '../../host';

// Each method acts for the app that its appId names, which can be another app than the caller.
export class ModerationModify implements IModerationModify {
	constructor(private readonly host: HostClient) {}

	public report(messageId: string, description: string, userId: string, appId: string): Promise<void> {
		return this.host.request('moderation.report', { messageId, description, userId, targetAppId: appId });
	}

	public dismissReportsByMessageId(messageId: IMessage['id'], reason: string, action: string, appId: string): Promise<void> {
		return this.host.request('moderation.dismissReportsByMessageId', { messageId, reason, action, targetAppId: appId });
	}

	public dismissReportsByUserId(userId: IUser['id'], reason: string, action: string, appId: string): Promise<void> {
		return this.host.request('moderation.dismissReportsByUserId', { userId, reason, action, targetAppId: appId });
	}
}
