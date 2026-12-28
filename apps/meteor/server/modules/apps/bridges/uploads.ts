import type { IAppServerOrchestrator } from '@rocket.chat/apps';
import type { IUpload } from '@rocket.chat/apps-engine/definition/uploads';
import type { IUploadDetails } from '@rocket.chat/apps-engine/definition/uploads/IUploadDetails';
import { UploadBridge } from '@rocket.chat/apps/dist/server/bridges/UploadBridge';
import { Messages } from '@rocket.chat/models';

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
			const message = await sendFileLivechatMessage({ roomId: details.rid, visitorToken: details.visitorToken, file: uploadedFile });
			if (!message) {
				throw new Error(`Livechat room "${details.rid}" is no longer open for this visitor`);
			}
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
