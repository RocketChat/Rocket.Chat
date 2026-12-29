import { downloadMatrixMedia } from '@rocket.chat/e2ee-matrix/MatrixClient';
import type { MatrixMessage } from '@rocket.chat/e2ee-matrix/MatrixFailures';
import { parseMatrixMedia, type MatrixMediaContent } from '@rocket.chat/e2ee-matrix/MatrixMediaContent';

import { isMatrixEncryptedMessage } from '../../../lib/isMatrixEncryptedMessage';
import type { DeferredFile, DeferredFileAttachment } from '../deferredFile';
import type { MessageWithMdEnforced } from '../parseMessageTextToAstMarkdown';

const kinds: Record<MatrixMediaContent['msgtype'], DeferredFile['kind']> = {
	'm.image': 'image',
	'm.audio': 'audio',
	'm.video': 'video',
	'm.file': 'file',
};

const toAttachment = ({ _id, rid, msg, md }: MessageWithMdEnforced, raw: unknown): DeferredFileAttachment => {
	let media: MatrixMediaContent;
	try {
		media = parseMatrixMedia(raw);
	} catch {
		return { type: 'file', deferred: { unavailable: 'Federation_Matrix_Media_unsupported' } };
	}
	const { filename, info, msgtype } = media;
	return {
		type: 'file',
		title: filename,
		size: info.size,
		...(msg && msg !== filename && { descriptionMd: md }),
		deferred: {
			key: JSON.stringify([_id, rid, media]),
			kind: kinds[msgtype],
			type: info.mimetype,
			open: () => downloadMatrixMedia(rid, media),
		},
	};
};

export const hasMatrixMedia = (message: MatrixMessage): boolean =>
	message.t === 'e2e' && message.e2e === 'done' && isMatrixEncryptedMessage(message) && message.matrixMedia !== undefined;

/** Shows only the authenticated file and its caption: the other fields come from the server, outside the encryption. */
export const normalizeMatrixMedia = (message: MessageWithMdEnforced): MessageWithMdEnforced => ({
	...message,
	md: [],
	attachments: [toAttachment(message, message.matrixMedia)],
	blocks: undefined,
	urls: undefined,
	actionLinks: undefined,
	location: undefined,
});
