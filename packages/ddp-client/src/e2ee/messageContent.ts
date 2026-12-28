import type { EncryptedContent, IMessage } from '@rocket.chat/core-typings';

type Attachment = NonNullable<IMessage['attachments']>[number];
type WithFileId = { fileId?: string };

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const isPlainObject = (value: unknown): boolean => isObject(value) && !Array.isArray(value);
const isObjectList = (value: unknown): boolean => Array.isArray(value) && value.every(isPlainObject);
const isString = (value: unknown): value is string => typeof value === 'string';

// The sender controls the decrypted payload, so only the fields a client encrypts, with the expected shape, may reach the record.
const CONTENT_FIELDS = {
	message: { msg: isString, attachments: isObjectList, files: isObjectList, file: isPlainObject },
	upload: { type: isString, typeGroup: isString, name: isString, encryption: isPlainObject, hashes: isPlainObject },
} satisfies Record<string, Record<string, (value: unknown) => boolean>>;

export type ContentKind = keyof typeof CONTENT_FIELDS;

export type DecryptedContent = Record<string, unknown> & Pick<Partial<IMessage>, 'attachments' | 'files' | 'file' | 'msg'>;

export const pickContentFields = (decrypted: object, kind: ContentKind): DecryptedContent => {
	const payload: Record<string, unknown> = { ...decrypted };
	// Old mobile apps wrote the message in `text`.
	if (kind === 'message' && isString(payload.text) && !('msg' in payload)) {
		payload.msg = payload.text;
	}

	return Object.fromEntries(
		Object.entries<(value: unknown) => boolean>(CONTENT_FIELDS[kind])
			.filter(([field, isValid]) => isValid(payload[field]))
			.map(([field]) => [field, payload[field]]),
	);
};

export const getEncryptedContent = ({ content }: { content?: unknown }): EncryptedContent | undefined => {
	if (!isObject(content) || !isString(content.ciphertext)) {
		return undefined;
	}

	const isV1 = content.algorithm === 'rc.v1.aes-sha2';
	const isV2 = content.algorithm === 'rc.v2.aes-sha2' && isString(content.iv) && isString(content.kid);
	return isV1 || isV2 ? (content as EncryptedContent) : undefined;
};

const isOfType = (attachment: Attachment, type: string): attachment is Attachment & WithFileId =>
	'type' in attachment && attachment.type === type;

/** The server can't remove a deleted file from the encrypted attachments, so it marks the removal in the visible ones. */
export const applyRemovedFiles = (
	decrypted: IMessage['attachments'],
	visible: IMessage['attachments'],
	messageFileId: string | undefined,
): IMessage['attachments'] => {
	const removed = visible?.filter((attachment) => isOfType(attachment, 'removed-file')) ?? [];
	const everyFileRemoved = removed.find(({ fileId }) => !fileId);

	return decrypted?.map((attachment) => {
		if (!isOfType(attachment, 'file')) {
			return attachment;
		}

		const fileId = attachment.fileId || messageFileId;
		return everyFileRemoved ?? removed.find((removedFile) => fileId && removedFile.fileId === fileId) ?? attachment;
	});
};
