import type { IExtraRoomParams } from '@rocket.chat/apps-engine/definition/accessors/ILivechatCreator';
import type {
	IDepartment,
	ILivechatMessage,
	ILivechatRoom,
	ILivechatTransferData,
	IVisitor,
	IVisitorExternalIdentifier,
	ResolveVisitorContactData,
} from '@rocket.chat/apps-engine/definition/livechat';
import type { IMessage } from '@rocket.chat/apps-engine/definition/messages';
import type { IUser } from '@rocket.chat/apps-engine/definition/users';
import { z } from 'zod';

import { request, shaped, type } from '../../rpc/contract';
import { Ref, userShape } from './shared';

const optionalString = z.string().optional();

const nullishString = z.string().nullish();

/** A visitor of which every field is optional and accepts null. */
const visitorShape = shaped<IVisitor>()({
	token: nullishString,
	id: nullishString,
	username: nullishString,
	name: nullishString,
	department: nullishString,
	phone: z.array(z.looseObject({ phoneNumber: z.string() })).nullish(),
	visitorEmails: z.array(z.looseObject({ address: z.string() })).nullish(),
	externalIds: z.array(z.looseObject({ entityId: z.string() })).nullish(),
});

/** A livechat room checked on its id, and on its visitor when it has one. */
const livechatRoomShape = shaped<ILivechatRoom>()({ id: z.string(), visitor: visitorShape.optional() });

/** A user whose id is optional. */
const agentShape = shaped<IUser>()({ id: optionalString });

/** The message of a visitor: it carries the room and the token, and the visitor or the sender when it has one. */
const livechatMessageShape = shaped<ILivechatMessage>()({
	room: Ref,
	token: z.string(),
	visitor: visitorShape.optional(),
	sender: Ref.optional(),
});

/** An external identifier without the app id: the entity id, and optional metadata. */
const externalIdShape = shaped<Omit<IVisitorExternalIdentifier, 'appId'>>()({
	entityId: z.string(),
	metadata: z.record(z.string(), z.unknown()).optional(),
});

/** A phone or an email to find a visitor by. */
const contactDataShape: z.ZodType<ResolveVisitorContactData> = z.union([
	z.looseObject({ phone: z.string() }),
	z.looseObject({ email: z.string() }),
]);

const transferDataShape = shaped<ILivechatTransferData>()({
	currentRoom: livechatRoomShape,
	targetAgent: agentShape.optional(),
	targetDepartment: optionalString,
});

const extraParamsShape = shaped<IExtraRoomParams>()({
	source: z
		.looseObject({
			type: optionalString,
			sidebarIcon: optionalString,
			defaultIcon: optionalString,
			label: optionalString,
			destination: optionalString,
		})
		.optional(),
	customFields: z.record(z.string(), z.unknown()).optional(),
});

/** A Mongo query: any object. */
const visitorQuery: z.ZodType<object> = z.looseObject({});

const customFieldsData = z.strictObject({ token: z.string(), key: z.string(), value: z.string(), overwrite: z.boolean() });

export const livechat = {
	isOnline: request({
		input: z.strictObject({ departmentId: optionalString }),
		output: type<boolean | undefined>(),
	}),
	isOnlineAsync: request({
		input: z.strictObject({ departmentId: optionalString }),
		output: type<boolean | undefined>(),
	}),
	createMessage: request({
		input: z.strictObject({ message: livechatMessageShape }),
		output: type<string | undefined>(),
	}),
	createVisitor: request({
		input: z.strictObject({ visitor: visitorShape }),
		output: type<string | undefined>(),
	}),
	createAndReturnVisitor: request({
		input: z.strictObject({ visitor: visitorShape }),
		output: type<IVisitor | undefined>(),
	}),
	findVisitors: request({
		input: z.strictObject({ query: visitorQuery }),
		output: type<IVisitor[] | undefined>(),
	}),
	findVisitorById: request({
		input: z.strictObject({ id: z.string() }),
		output: type<IVisitor | undefined>(),
	}),
	findVisitorByEmail: request({
		input: z.strictObject({ email: z.string() }),
		output: type<IVisitor | undefined>(),
	}),
	findVisitorByToken: request({
		input: z.strictObject({ token: z.string() }),
		output: type<IVisitor | undefined>(),
	}),
	findVisitorByPhoneNumber: request({
		input: z.strictObject({ phoneNumber: z.string() }),
		output: type<IVisitor | undefined>(),
	}),
	resolveVisitor: request({
		input: z.strictObject({ externalId: externalIdShape, contactData: contactDataShape.optional() }),
		output: type<IVisitor | undefined>(),
	}),
	transferVisitor: request({
		input: z.strictObject({ visitor: visitorShape, transferData: transferDataShape }),
		output: type<boolean | undefined>(),
	}),
	updateVisitorExternalId: request({
		input: z.strictObject({ visitorId: z.string(), externalId: externalIdShape }),
		output: type<IVisitor | undefined>(),
	}),
	createRoom: request({
		input: z.strictObject({ visitor: visitorShape, agent: agentShape.optional(), extraParams: extraParamsShape.optional() }),
		output: type<ILivechatRoom | undefined>(),
	}),
	closeRoom: request({
		input: z.strictObject({ room: livechatRoomShape, comment: z.string(), closer: userShape.optional() }),
		output: type<boolean | undefined>(),
	}),
	countOpenRoomsByAgentId: request({
		input: z.strictObject({ agentId: z.string() }),
		output: type<number | undefined>(),
	}),
	findOpenRoomsByAgentId: request({
		input: z.strictObject({ agentId: z.string() }),
		output: type<ILivechatRoom[] | undefined>(),
	}),
	findRooms: request({
		input: z.strictObject({ visitor: visitorShape, departmentId: z.string().nullable().optional() }),
		output: type<ILivechatRoom[] | undefined>(),
	}),
	findDepartmentByIdOrName: request({
		input: z.strictObject({ value: z.string() }),
		output: type<IDepartment | undefined>(),
	}),
	findDepartmentsEnabledWithAgents: request({
		input: z.strictObject({}),
		output: type<IDepartment[] | undefined>(),
	}),
	fetchLivechatRoomMessages: request({
		input: z.strictObject({ roomId: z.string() }),
		output: type<IMessage[] | undefined>(),
	}),
	setCustomFields: request({
		input: z.strictObject({ data: customFieldsData }),
		output: type<number | undefined>(),
	}),
};
