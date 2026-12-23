import * as z from 'zod';

import { EncryptedContentSchema, type EncryptedContent } from './IMessage';
import { IRocketChatRecordSchema } from './IRocketChatRecord';
import { IUserSchema } from './IUser';
import { JsonWebKeySchema, TimestampSchema } from './utils';

export const IUploadSchema = IRocketChatRecordSchema.extend({
	typeGroup: z.string().optional(),
	description: z.string().optional(),
	type: z.string().optional(),
	name: z.string().optional(),
	aliases: z.string().optional(),
	extension: z.string().optional(),
	complete: z.boolean().optional(),
	rid: z.string().optional(),
	contactId: z.string().optional(),
	uid: z.string().optional(),
	uploading: z.boolean().optional(),
	userId: z.string().optional(),
	progress: z.number().optional(),
	etag: z.string().optional(),
	size: z.number().optional(),
	identify: z
		.object({
			format: z.string().optional(),
			size: z
				.object({
					width: z.number(),
					height: z.number(),
				})
				.optional(),
			pages: z.number().optional(),
		})
		.optional(),
	store: z.string().optional(),
	path: z.string().optional(),
	token: z.string().optional(),
	uploadedAt: TimestampSchema.optional(),
	modifiedAt: TimestampSchema.optional(),
	expiresAt: TimestampSchema.optional(),
	url: z.string().optional(),
	originalStore: z.string().optional(),
	originalId: z.string().optional(),
	message_id: z.string().optional(),
	instanceId: z.string().optional(),
	AmazonS3: z.object({ path: z.string() }).optional(),
	s3: z.object({ path: z.string() }).optional(),
	GoogleStorage: z.object({ path: z.string() }).optional(),
	googleCloudStorage: z.object({ path: z.string() }).optional(),
	content: EncryptedContentSchema.optional(),
	encryption: z
		.object({
			iv: z.string(),
			key: JsonWebKeySchema,
		})
		.optional(),
	hashes: z.object({ sha256: z.string() }).optional(),
	federation: z
		.object({
			encrypted: z.literal(true).optional(),
			mxcUri: z.string(),
			mrid: z.string(),
			serverName: z.string(),
			mediaId: z.string(),
		})
		.optional(),
});

export type IUpload = z.infer<typeof IUploadSchema>;

export const IUploadWithUserSchema = IUploadSchema.extend({
	user: IUserSchema.pick({ _id: true, name: true, username: true }).optional(),
});

export type IUploadWithUser = z.infer<typeof IUploadWithUserSchema>;

export interface IE2EEUpload extends IUpload {
	content: EncryptedContent;
}

export type IUploadToConfirm = Pick<IUpload, '_id' | 'name' | 'content'>;

export const isE2EEUpload = (upload: IUpload): upload is IE2EEUpload => Boolean(upload?.content?.ciphertext && upload?.content?.algorithm);
