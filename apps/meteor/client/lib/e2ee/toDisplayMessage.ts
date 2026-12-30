import type { IMessage } from '@rocket.chat/core-typings';
import { downloadMatrixMedia } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { matrixReadLabel, type MatrixMessage } from '@rocket.chat/e2ee-matrix/MatrixFailures';
import { parseMatrixMedia, type MatrixMediaContent } from '@rocket.chat/e2ee-matrix/MatrixMediaContent';
import type { TranslationKey } from '@rocket.chat/ui-contexts';

import { isMatrixEncryptedMessage } from '../../../lib/isMatrixEncryptedMessage';
import type { DeferredFile, DeferredFileAttachment } from '../deferredFile';

export type DisplayMessage<TMessage extends IMessage = IMessage> = TMessage & {
	/** Why the content cannot be shown, to be shown in its place. */
	unreadable?: TranslationKey;
};

const kinds: Record<MatrixMediaContent['msgtype'], DeferredFile['kind']> = {
	'm.image': 'image',
	'm.audio': 'audio',
	'm.video': 'video',
	'm.file': 'file',
};

const toAttachment = ({ _id, rid, msg, matrixMedia }: IMessage): DeferredFileAttachment => {
	let media: MatrixMediaContent;
	try {
		media = parseMatrixMedia(matrixMedia);
	} catch {
		return { type: 'file', deferred: { unavailable: 'Federation_Matrix_Media_unsupported' } };
	}
	const { filename, info, msgtype } = media;
	return {
		type: 'file',
		title: filename,
		size: info.size,
		...(msg && msg !== filename && { description: msg }),
		deferred: {
			key: JSON.stringify([_id, rid, media]),
			kind: kinds[msgtype],
			type: info.mimetype,
			open: () => downloadMatrixMedia(rid, media),
		},
	};
};

// The server can write these beside the ciphertext, and nothing authenticates them.
const unprotected = {
	alias: undefined,
	avatar: undefined,
	emoji: undefined,
	md: undefined,
	mentions: undefined,
	channels: undefined,
	translations: undefined,
	attachments: undefined,
	file: undefined,
	files: undefined,
	blocks: undefined,
	urls: undefined,
	actionLinks: undefined,
	location: undefined,
	unreadable: undefined,
};

/** The message in the format every component reads. An end-to-end encrypted one keeps only the content its encryption protects. */
export const toDisplayMessage = <TMessage extends IMessage>(message: TMessage): DisplayMessage<TMessage> => {
	if (message.t !== 'e2e' || !isMatrixEncryptedMessage(message)) {
		return 'unreadable' in message ? { ...message, unreadable: undefined } : message;
	}
	const display = { ...message, ...unprotected };
	if (message.e2e !== 'done') {
		return { ...display, msg: '', unreadable: matrixReadLabel((message as MatrixMessage).matrixError) };
	}
	return message.matrixMedia === undefined ? display : { ...display, msg: '', attachments: [toAttachment(message)] };
};
