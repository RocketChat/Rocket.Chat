import * as UiKit from '@rocket.chat/ui-kit';
import * as z from 'zod';

import { IBannerSchema } from './IBanner.js';
import { ICalendarEventSchema } from './ICalendarEvent.js';
import { CallHistoryItemSchema, CallHistoryItemStateSchema } from './ICallHistoryItem.js';
import {
	CloudConfirmationPollDataPendingSchema,
	CloudConfirmationPollDataSuccessSchema,
	CloudRegistrationIntentDataSchema,
	CloudRegistrationStatusSchema,
} from './ICloud.js';
import { IContactPublicSchema } from './IContact.js';
import { ICustomSoundSchema } from './ICustomSound.js';
import { ICustomUserStatusSchema } from './ICustomUserStatus.js';
import { IEmailInboxSchema } from './IEmailInbox.js';
import { IEmojiCustomSchema } from './IEmojiCustom.js';
import { IIncomingIntegrationSchema, IOutgoingIntegrationSchema } from './IIntegration.js';
import { IIntegrationHistorySchema } from './IIntegrationHistory.js';
import { IInviteSchema } from './IInvite.js';
import { IMeApiUserSchema } from './IMeApiUser.js';
import { IMessageSchema } from './IMessage/IMessage.js';
import * as MessageSchemas from './IMessage/index.js';
import * as MarkdownSchemas from './IMessage/RootSchema.js';
import { IModerationAuditSchema, IModerationReportSchema } from './IModerationReport.js';
import { IImportSchema } from './import/IImport.js';
import { IOAuthAppsSchema } from './IOAuthApps.js';
import { IPermissionSchema } from './IPermission.js';
import { IReadReceiptWithUserSchema } from './IReadReceipt.js';
import { IRoleSchema } from './IRole.js';
import { IDirectoryChannelResultSchema, IRoomAdminSchema, IRoomSchema } from './IRoom.js';
import { DeviceManagementPopulatedSessionSchema, DeviceManagementSessionSchema } from './ISession.js';
import { ISubscriptionSchema } from './ISubscription.js';
import { ITeamSchema } from './ITeam.js';
import { IUploadWithUserSchema } from './IUpload.js';
import { IDirectoryUserResultSchema, IUserSchema } from './IUser.js';
import {
	ConferenceInstructionsSchema,
	DirectCallInstructionsSchema,
	IDirectVideoConferenceSchema,
	IGroupVideoConferenceSchema,
	ILivechatVideoConferenceSchema,
	IVoIPVideoConferenceSchema,
	LivechatInstructionsSchema,
} from './IVideoConference.js';
import { IMediaCallSchema } from './mediaCalls/IMediaCall.js';
import { SlashCommandSchema } from './SlashCommands/index.js';
import { UserStatusSchema } from './UserStatus.js';
import { VideoConferenceCapabilitiesSchema } from './VideoConferenceCapabilities.js';

const components = {
	IBanner: IBannerSchema,
	ICalendarEvent: ICalendarEventSchema,
	CallHistoryItem: CallHistoryItemSchema,
	CallHistoryItemState: CallHistoryItemStateSchema,
	CloudConfirmationPollDataPending: CloudConfirmationPollDataPendingSchema,
	CloudConfirmationPollDataSuccess: CloudConfirmationPollDataSuccessSchema,
	CloudRegistrationIntentData: CloudRegistrationIntentDataSchema,
	CloudRegistrationStatus: CloudRegistrationStatusSchema,
	ConferenceInstructions: ConferenceInstructionsSchema,
	DeviceManagementPopulatedSession: DeviceManagementPopulatedSessionSchema,
	DeviceManagementSession: DeviceManagementSessionSchema,
	DirectCallInstructions: DirectCallInstructionsSchema,
	IContactPublic: IContactPublicSchema,
	ICustomSound: ICustomSoundSchema,
	ICustomUserStatus: ICustomUserStatusSchema,
	IDirectVideoConference: IDirectVideoConferenceSchema,
	IDirectoryChannelResult: IDirectoryChannelResultSchema,
	IDirectoryUserResult: IDirectoryUserResultSchema,
	IEmailInbox: IEmailInboxSchema,
	IEmojiCustom: IEmojiCustomSchema,
	IGroupVideoConference: IGroupVideoConferenceSchema,
	IImport: IImportSchema,
	IIncomingIntegration: IIncomingIntegrationSchema,
	IIntegrationHistory: IIntegrationHistorySchema,
	IInvite: IInviteSchema,
	ILivechatVideoConference: ILivechatVideoConferenceSchema,
	IMeApiUser: IMeApiUserSchema,
	IMediaCall: IMediaCallSchema,
	IMessage: IMessageSchema,
	IModerationAudit: IModerationAuditSchema,
	IModerationReport: IModerationReportSchema,
	IOAuthApps: IOAuthAppsSchema,
	IOutgoingIntegration: IOutgoingIntegrationSchema,
	IPermission: IPermissionSchema,
	IReadReceiptWithUser: IReadReceiptWithUserSchema,
	IRole: IRoleSchema,
	IRoom: IRoomSchema,
	IRoomAdmin: IRoomAdminSchema,
	ISubscription: ISubscriptionSchema,
	ITeam: ITeamSchema,
	IUploadWithUser: IUploadWithUserSchema,
	IUser: IUserSchema,
	IVoIPVideoConference: IVoIPVideoConferenceSchema,
	LivechatInstructions: LivechatInstructionsSchema,
	SlashCommand: SlashCommandSchema,
	UserStatus: UserStatusSchema,
	VideoConferenceCapabilities: VideoConferenceCapabilitiesSchema,
};

const sharedComponents = [UiKit, MessageSchemas, MarkdownSchemas]
	.flatMap((module) => Object.entries(module))
	.filter((entry): entry is [string, z.ZodType] => entry[0].endsWith('Schema') && entry[1] instanceof z.ZodType)
	.map(([name, schema]) => [name.slice(0, -'Schema'.length), schema] as const);

const registry = z.registry<{ id: string }>();
for (const [id, schema] of [...sharedComponents, ...Object.entries(components)]) {
	registry.add(schema, { id });
}

const isUndefinedOnly = (schema: z.ZodType): boolean =>
	schema instanceof z.ZodOptional ? isUndefinedOnly(schema.unwrap() as z.ZodType) : schema instanceof z.ZodUndefined;

const generate = (): Record<string, z.core.JSONSchema.BaseSchema> => {
	const { schemas } = z.toJSONSchema(registry, {
		target: 'draft-2020-12',
		io: 'input',
		unrepresentable: 'any',
		uri: (id) => `#/components/schemas/${id}`,
		override: ({ jsonSchema, zodSchema }) => {
			const { shape } = zodSchema._zod.def as { shape?: Record<string, z.ZodType> };
			for (const [key, property] of Object.entries(shape ?? {})) {
				if (isUndefinedOnly(property)) {
					delete jsonSchema.properties?.[key];
				}
			}
			if (jsonSchema.format === 'date-time') {
				delete jsonSchema.pattern;
			}
			if (jsonSchema.anyOf) {
				const options: z.ZodType[] = (zodSchema._zod.def as { options?: z.ZodType[] }).options ?? [];
				const members = jsonSchema.anyOf
					.filter((_member, index) => options[index]?._zod.def.type !== 'undefined')
					.toSorted((a, b) => Number(b.type === 'null') - Number(a.type === 'null'));
				delete jsonSchema.anyOf;
				const types = members.flatMap(({ type, ...rest }) => (typeof type === 'string' && !Object.keys(rest).length ? [type] : []));
				if (types.length === members.length) {
					jsonSchema.type = [...new Set(types)];
				} else {
					jsonSchema.oneOf = members;
				}
			}
			if (jsonSchema.enum || jsonSchema.const !== undefined) {
				delete jsonSchema.type;
			}
		},
	});

	return Object.fromEntries(Object.entries(schemas).map(([id, { $id: _id, $schema: _schema, ...schema }]) => [id, schema]));
};

let generated: Record<string, z.core.JSONSchema.BaseSchema> | undefined;

/** The JSON schemas the REST API validates responses against and documents, keyed by the name a `$ref` uses. */
export const schemas = {
	components: {
		get schemas() {
			generated ??= generate();
			return generated;
		},
	},
};
