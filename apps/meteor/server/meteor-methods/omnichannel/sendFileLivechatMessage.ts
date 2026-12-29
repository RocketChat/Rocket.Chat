import { ClientSafeError } from '@rocket.chat/core-services';
import type {
	FileAttachmentProps,
	ImageAttachmentProps,
	AudioAttachmentProps,
	VideoAttachmentProps,
	IMessage,
	IUpload,
} from '@rocket.chat/core-typings';
import { LivechatVisitors, LivechatRooms, Messages, Uploads } from '@rocket.chat/models';
import { Random } from '@rocket.chat/random';
import { ajv } from '@rocket.chat/rest-typings';

import { FileUpload } from '../../lib/media/file-upload';
import { withGuestHistoryWriteLease } from '../../lib/omnichannel/guestHistoryWriteLease';
import { sendMessageLivechat } from './sendMessageLivechat';

interface ISendFileLivechatMessage {
	roomId: string;
	visitorToken: string;
	file: IUpload;
	msgData?: { avatar?: string; emoji?: string; alias?: string; groupable?: boolean; msg?: string };
}

const isLivechatFileMessageData = ajv.compile<ISendFileLivechatMessage['msgData']>({
	type: 'object',
	properties: {
		avatar: { type: 'string' },
		emoji: { type: 'string' },
		alias: { type: 'string' },
		groupable: { type: 'boolean' },
		msg: { type: 'string' },
	},
	additionalProperties: false,
});

export const sendFileLivechatMessage = async ({
	roomId,
	visitorToken,
	file,
	msgData = {},
}: ISendFileLivechatMessage): Promise<(Partial<IMessage> & { newRoom: boolean; showConnecting: boolean }) | false> => {
	let expireUpload = true;
	try {
		return await withGuestHistoryWriteLease(visitorToken, async () => {
			const visitor = await LivechatVisitors.getVisitorByToken(visitorToken);
			const room = visitor && (await LivechatRooms.findOneOpenByRoomIdAndVisitorToken(roomId, visitorToken));

			// The file is already stored, so a rejected message must not leave it behind.
			if (!room) {
				return false;
			}

			if (!isLivechatFileMessageData(msgData)) {
				throw new ClientSafeError('error-invalid-arguments', 'Invalid arguments', {
					method: 'sendFileLivechatMessage',
				});
			}

			const fileUrl = file.name && FileUpload.getPath(`${file._id}/${encodeURI(file.name)}`);

			const attachment: Partial<FileAttachmentProps> = {
				title: file.name,
				type: 'file',
				description: file.description,
				title_link: fileUrl,
				title_link_download: true,
			};

			if (file.type && /^image\/.+/.test(file.type)) {
				(attachment as ImageAttachmentProps).image_url = fileUrl || '';
				(attachment as ImageAttachmentProps).image_type = file.type;
				(attachment as ImageAttachmentProps).image_size = file.size;
				if (file.identify?.size) {
					(attachment as ImageAttachmentProps).image_dimensions = file.identify.size;
				}
				(attachment as ImageAttachmentProps).image_preview = await FileUpload.resizeImagePreview(file);
			} else if (file.type && /^audio\/.+/.test(file.type)) {
				(attachment as AudioAttachmentProps).audio_url = fileUrl || '';
				(attachment as AudioAttachmentProps).audio_type = file.type;
				(attachment as AudioAttachmentProps).audio_size = file.size;
			} else if (file.type && /^video\/.+/.test(file.type)) {
				(attachment as VideoAttachmentProps).video_url = fileUrl || '';
				(attachment as VideoAttachmentProps).video_type = file.type;
				(attachment as VideoAttachmentProps).video_size = file.size || 0;
			}

			const msg = Object.assign(
				{
					_id: Random.id(),
					rid: roomId,
					ts: new Date(),
					msg: '',
					file: {
						_id: file._id,
						name: file.name,
						type: file.type,
					},
					files: [
						{
							_id: file._id,
							name: file.name,
							type: file.type,
						},
					],
					groupable: false,
					attachments: [attachment],
					token: visitorToken,
				},
				msgData,
			);

			// Once the send starts, keep the upload unless we can confirm no message owns it.
			expireUpload = false;
			const result = await sendMessageLivechat({ message: msg, guestHistoryWriteLeaseHeld: true }).catch(async (error: unknown) => {
				// A post-save hook can reject after insertion.
				expireUpload = !(await Messages.getMessageByFileId(file._id));
				throw error;
			});
			if (result._id) {
				return result;
			}

			// A pre-send hook can prevent insertion while the wrapper still returns room flags.
			const saved = await Messages.getMessageByFileId(file._id);
			expireUpload = !saved;
			return saved ? { ...result, _id: saved._id } : false;
		});
	} finally {
		if (expireUpload) {
			await Uploads.expireById(file._id);
		}
	}
};
