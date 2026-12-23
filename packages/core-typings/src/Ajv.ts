import * as UiKit from '@rocket.chat/ui-kit';
import * as z from 'zod';

import { IBannerSchema } from './IBanner';
import { ICalendarEventSchema } from './ICalendarEvent';
import { CallHistoryItemSchema, CallHistoryItemStateSchema } from './ICallHistoryItem';
import {
	CloudConfirmationPollDataPendingSchema,
	CloudConfirmationPollDataSuccessSchema,
	CloudRegistrationIntentDataSchema,
	CloudRegistrationStatusSchema,
} from './ICloud';
import { IContactPublicSchema } from './IContact';
import { ICustomSoundSchema } from './ICustomSound';
import { ICustomUserStatusSchema } from './ICustomUserStatus';
import { IEmailInboxSchema } from './IEmailInbox';
import { IEmojiCustomSchema } from './IEmojiCustom';
import { IIncomingIntegrationSchema, IOutgoingIntegrationSchema } from './IIntegration';
import { IIntegrationHistorySchema } from './IIntegrationHistory';
import { IInviteSchema } from './IInvite';
import { IMeApiUserSchema } from './IMeApiUser';
import * as MessageSchemas from './IMessage';
import { IMessageSchema } from './IMessage/IMessage';
import * as MarkdownSchemas from './IMessage/RootSchema';
import { IModerationAuditSchema, IModerationReportSchema } from './IModerationReport';
import { IImportSchema } from './import/IImport';
import { IOAuthAppsSchema } from './IOAuthApps';
import { IPermissionSchema } from './IPermission';
import { IReadReceiptWithUserSchema } from './IReadReceipt';
import { IRoleSchema } from './IRole';
import { IDirectoryChannelResultSchema, IRoomAdminSchema, IRoomSchema } from './IRoom';
import { DeviceManagementPopulatedSessionSchema, DeviceManagementSessionSchema } from './ISession';
import { ISubscriptionSchema } from './ISubscription';
import { ITeamSchema } from './ITeam';
import { IUploadWithUserSchema } from './IUpload';
import { IDirectoryUserResultSchema, IMeteorLoginTokenSchema, IPersonalAccessTokenSchema, IUserSchema } from './IUser';
import {
	ConferenceInstructionsSchema,
	DirectCallInstructionsSchema,
	IDirectVideoConferenceSchema,
	IGroupVideoConferenceSchema,
	ILivechatVideoConferenceSchema,
	IVoIPVideoConferenceSchema,
	LivechatInstructionsSchema,
} from './IVideoConference';
import { IMediaCallSchema } from './mediaCalls/IMediaCall';
import { SlashCommandSchema } from './SlashCommands';
import { UserStatusSchema } from './UserStatus';
import { VideoConferenceCapabilitiesSchema } from './VideoConferenceCapabilities';

// Active and suspended Matrix device bindings belong only to stored login sessions.
const apiLoginTokenSchema = z.union([IMeteorLoginTokenSchema.omit({ matrixDevice: true }), IPersonalAccessTokenSchema]);
const apiUserServicesSchema = IUserSchema.shape.services.unwrap().extend({
	resume: z.object({ loginTokens: z.array(apiLoginTokenSchema).optional() }).optional(),
});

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
	IUser: IUserSchema.extend({ services: apiUserServicesSchema.optional() }),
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
