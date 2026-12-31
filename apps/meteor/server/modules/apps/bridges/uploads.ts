import type { IAppServerOrchestrator } from '@rocket.chat/apps';
import type { IVisitorUploadReceipt } from '@rocket.chat/apps-engine/definition/accessors/IUploadCreator';
import type { IUpload } from '@rocket.chat/apps-engine/definition/uploads';
import type { IUploadDetails } from '@rocket.chat/apps-engine/definition/uploads/IUploadDetails';
import { UploadBridge, type VisitorUploadDetails } from '@rocket.chat/apps/dist/server/bridges/UploadBridge';
import { LivechatRooms, Messages } from '@rocket.chat/models';

import { determineFileType } from '../../../../ee/lib/misc/determineFileType';
import { FileUpload } from '../../../lib/media/file-upload';
import { sendFileMessage } from '../../../meteor-methods/messages/sendFileMessage';
import { sendFileLivechatMessage } from '../../../meteor-methods/omnichannel/sendFileLivechatMessage';
import { settings } from '../../../settings';

const getUploadDetails = (details: IUploadDetails): Partial<IUploadDetails> => {
	const { threadId, ...rest } = details;
	if (rest.visitorToken) {
		const { userId, ...result } = rest;
		return result;
	}
	return rest;
};

const assertValidThread = async ({ threadId, rid, visitorToken }: IUploadDetails): Promise<void> => {
	if (!threadId) {
		return;
	}
	if (visitorToken) {
		throw new Error('Uploads by a Livechat visitor cannot target a thread');
	}
	if (!settings.get<boolean>('Threads_enabled')) {
		throw new Error('Threads are disabled');
	}
	const parent = await Messages.findOneById(threadId, { projection: { rid: 1 } });
	if (!parent) {
		throw new Error(`Thread parent message "${threadId}" not found`);
	}
	if (parent.rid !== rid) {
		throw new Error(`Thread parent message "${threadId}" is not in room "${rid}"`);
	}
};
export class AppUploadBridge extends UploadBridge {
	constructor(private readonly orch: IAppServerOrchestrator) {
		super();
	}

	protected async getById(id: string, appId: string): Promise<IUpload> {
		this.orch.debugLog(`The App ${appId} is getting the upload: "${id}"`);

		// #TODO: #AppsEngineTypes - Remove explicit types and typecasts once the apps-engine definition/implementation mismatch is fixed.
		const promise: Promise<IUpload | undefined> = this.orch.getConverters()?.get('uploads').convertById(id);
		return promise as Promise<IUpload>;
	}

	protected async getBuffer(upload: IUpload, appId: string): Promise<Buffer> {
		this.orch.debugLog(`The App ${appId} is getting the upload: "${upload.id}"`);

		const rocketChatUpload = this.orch.getConverters()?.get('uploads').convertToRocketChat(upload);

		const result = await FileUpload.getBuffer(rocketChatUpload);

		if (!(result instanceof Buffer)) {
			throw new Error('Unknown error');
		}

		return result;
	}

	protected async createVisitorUpload(details: VisitorUploadDetails, buffer: Buffer): Promise<IVisitorUploadReceipt> {
		const { filename, rid, visitorToken, caption } = details;
		if (
			!Buffer.isBuffer(buffer) ||
			typeof caption !== 'string' ||
			[filename, rid, visitorToken].some((value) => typeof value !== 'string' || !value.trim())
		) {
			throw new Error('Invalid visitor upload');
		}
		if (!settings.get<boolean>('Livechat_fileupload_enabled') || !settings.get<boolean>('FileUpload_Enabled')) {
			throw new Error('Visitor uploads are disabled');
		}
		const type = await determineFileType(buffer, filename);
		const metadata = { name: filename, size: buffer.length, type, rid, visitorToken };
		const file = await FileUpload.getStore('Uploads').insert(metadata, buffer);
		const sent = await sendFileLivechatMessage({ roomId: rid, visitorToken, file, msgData: { msg: caption } });
		if (!sent || sent.newRoom || sent.rid !== rid || typeof sent._id !== 'string' || !sent._id.trim() || sent._id === file._id) {
			throw new Error('Visitor upload message not confirmed');
		}
		const stored = await Messages.findOneById(sent._id);
		const room = await LivechatRooms.findOneOpenByRoomIdAndVisitorToken(rid, visitorToken);
		if (
			!room?.v._id ||
			!stored ||
			stored._id !== sent._id ||
			stored.rid !== rid ||
			stored.t ||
			stored.u?._id !== room.v._id ||
			stored.token !== visitorToken ||
			stored.msg !== caption ||
			stored.file?._id !== file._id ||
			stored.files?.length !== 1 ||
			stored.files[0]?._id !== file._id ||
			!stored.attachments?.length
		) {
			throw new Error('Visitor upload message readback failed');
		}
		return { uploadId: file._id, messageId: stored._id };
	}

	protected async createUpload(details: IUploadDetails, buffer: Buffer, appId: string): Promise<IUpload> {
		this.orch.debugLog(`The App ${appId} is creating an upload "${details.name}"`);

		if (!details.userId && !details.visitorToken) {
			throw new Error('Missing user to perform the upload operation');
		}

		await assertValidThread(details);

		const fileStore = FileUpload.getStore('Uploads');

		details.type = await determineFileType(buffer, details.name);

		const uploadedFile = await fileStore.insert(getUploadDetails(details), buffer);
		this.orch.debugLog(`The App ${appId} has created an upload`, uploadedFile);
		if (details.visitorToken) {
			await sendFileLivechatMessage({ roomId: details.rid, visitorToken: details.visitorToken, file: uploadedFile });
		} else {
			await sendFileMessage(details.userId, {
				roomId: details.rid,
				file: uploadedFile,
				...(details.threadId && { msgData: { tmid: details.threadId } }),
			});
		}
		return this.orch.getConverters()?.get('uploads').convertToApp(uploadedFile);
	}
}
