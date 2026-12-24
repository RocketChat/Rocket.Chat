import * as z from 'zod';

import { IRocketChatRecordSchema } from './IRocketChatRecord.js';
import { TimestampSchema } from './utils.js';

export const ContactSourceSchema = z.enum(['outlook', 'local']);

export type ContactSource = z.infer<typeof ContactSourceSchema>;

export const ContactSyncProviderSchema = z.enum(['graph', 'ews']);

export type ContactSyncProvider = z.infer<typeof ContactSyncProviderSchema>;

export const IContactPhoneSchema = z.object({
	// As it came from the source, kept for display.
	raw: z.string(),
	// E.164, the reverse lookup key for caller id. Absent when `raw` carried no resolvable country.
	e164: z.string().optional(),
	label: z.string().optional(),
});

export type IContactPhone = z.infer<typeof IContactPhoneSchema>;

export const IContactEmailSchema = z.object({
	address: z.string(),
	// Only local contacts carry one: neither EWS nor Graph v1.0 says the address type
	label: z.string().optional(),
});

export type IContactEmail = z.infer<typeof IContactEmailSchema>;

/** A personal contact. Distinct from `ILivechatContact` */
export const IContactSchema = IRocketChatRecordSchema.extend({
	uid: z.string(),
	source: ContactSourceSchema,
	displayName: z.string(),
	givenName: z.string().optional(),
	surname: z.string().optional(),
	companyName: z.string().optional(),
	officeLocation: z.string().optional(),
	emails: z.array(IContactEmailSchema),
	phones: z.array(IContactPhoneSchema),
	categories: z.array(z.string()).optional(),
	favorite: z.boolean().optional(),
	avatarETag: z.string().optional(),
	syncProvider: ContactSyncProviderSchema.optional(),
	externalId: z.string().optional(),
	folderId: z.string().optional(),
	lastSyncAt: TimestampSchema.optional(),
});

export type IContact = z.infer<typeof IContactSchema>;

export const IContactPublicSchema = IContactSchema.omit({ uid: true, externalId: true, folderId: true, lastSyncAt: true });

export type IContactPublic = z.infer<typeof IContactPublicSchema>;

export const isContactFavoriteEditable = ({ source, syncProvider }: Pick<IContact, 'source' | 'syncProvider'>): boolean =>
	source === 'local' || syncProvider === 'graph';
