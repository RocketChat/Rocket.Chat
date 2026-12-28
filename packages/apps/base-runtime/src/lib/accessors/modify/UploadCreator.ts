import type { IUploadCreator, IVisitorUploadDescriptor, IVisitorUploadReceipt } from '@rocket.chat/apps-engine/definition/accessors';
import type { IUpload } from '@rocket.chat/apps-engine/definition/uploads';
import type { IUploadDescriptor } from '@rocket.chat/apps-engine/definition/uploads/IUploadDescriptor';
import type { IUploadDetails } from '@rocket.chat/apps-engine/definition/uploads/IUploadDetails';
import type { IUser } from '@rocket.chat/apps-engine/definition/users';

import { bridgeCall } from '../../bridges/bridgeCall';
import type * as Messenger from '../../messenger';

export class UploadCreator implements IUploadCreator {
	constructor(private readonly senderFn: typeof Messenger.sendRequest) {}

	public async uploadVisitorBuffer(buffer: Buffer, descriptor: IVisitorUploadDescriptor): Promise<IVisitorUploadReceipt> {
		if ('user' in descriptor || 'threadId' in descriptor) {
			throw new Error('Visitor uploads cannot specify a user or thread');
		}
		const { filename, room, visitorToken, caption } = descriptor;
		const receipt = await bridgeCall<IVisitorUploadReceipt>(
			this.senderFn,
			'getUploadBridge',
			'doCreateVisitorUpload',
			{ filename, rid: room.id, visitorToken, caption },
			buffer,
			'APP_ID',
		);
		if (
			!receipt ||
			[receipt.uploadId, receipt.messageId].some((id) => typeof id !== 'string' || !id.trim()) ||
			receipt.uploadId === receipt.messageId
		) {
			throw new Error('Invalid visitor upload receipt');
		}
		return receipt;
	}

	public async uploadBuffer(buffer: Buffer, descriptor: IUploadDescriptor): Promise<IUpload> {
		if (!Object.hasOwn(descriptor, 'user') && !descriptor.visitorToken) {
			descriptor.user = (await bridgeCall(this.senderFn, 'getUserBridge', 'doGetAppUser', 'APP_ID')) as IUser;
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
