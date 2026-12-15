import type { IUploadCreator } from '@rocket.chat/apps-engine/definition/accessors';
import type { IUpload } from '@rocket.chat/apps-engine/definition/uploads';
import type { IUploadDescriptor } from '@rocket.chat/apps-engine/definition/uploads/IUploadDescriptor';
import type { IUploadDetails } from '@rocket.chat/apps-engine/definition/uploads/IUploadDetails';
import type { IUser } from '@rocket.chat/apps-engine/definition/users';

import { bridgeCall } from '../../bridges/bridgeCall';
import { createHostClient } from '../../host';
import type * as Messenger from '../../messenger';

export class UploadCreator implements IUploadCreator {
	private readonly host = createHostClient((request) => this.senderFn(request));

	constructor(private readonly senderFn: typeof Messenger.sendRequest) {}

	public async uploadBuffer(buffer: Buffer, descriptor: IUploadDescriptor): Promise<IUpload> {
		if (!Object.hasOwn(descriptor, 'user') && !descriptor.visitorToken) {
			descriptor.user = (await this.host.request('user.getAppUser', {})) as IUser;
		}

		const details = {
			name: descriptor.filename,
			size: buffer.length,
			rid: descriptor.room.id,
			userId: descriptor.user?.id,
			visitorToken: descriptor.visitorToken,
			...(descriptor.threadId && { threadId: descriptor.threadId }),
		} as IUploadDetails;

		return bridgeCall<IUpload>(this.senderFn, 'getUploadBridge', 'doCreateUpload', details, buffer, 'APP_ID');
	}
}
