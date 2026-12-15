import type {
	IAbacAttribute,
	IAbacAttributeDefinition,
	IAbacAssignableAttribute,
	IAbacSecurityPolicy,
	AbacSecurityPolicyCheck,
	AbacSecurityPolicySummary,
	AbacMembershipGroup,
	AbacPreviewCursor,
	IAbacMembershipPreview,
	IAbacRoomMembershipPreview,
	IAuditServerActor,
	IRoom,
	IRoomAbacRedaction,
	IRoomSecurityLabels,
	ISecurityLabel,
	SecurityLabelDescription,
	SecurityLabelOptions,
	IServerEvents,
	IXmppPeerClearance,
} from '@rocket.chat/core-typings';
import type { PaginatedResult, PaginatedRequest } from '@rocket.chat/rest-typings';
import {
	ABAC_ATTRIBUTE_VALUE_PATTERN,
	abacCreationAttributesSchema,
	ajv,
	ajvQuery,
	paginatedResponseProperties,
	paginationQueryProperties,
} from '@rocket.chat/rest-typings';

const ATTRIBUTE_KEY_PATTERN = '^[A-Za-z0-9_-]+$';
const MAX_ROOM_ATTRIBUTE_VALUES = 10;
const MAX_USERS_SYNC_ITEMS = 100;
const MAX_ROOM_ATTRIBUTE_KEYS = 10;

const GenericSuccess = {
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
	},
	additionalProperties: false,
};

export const GenericSuccessSchema = ajv.compile<void>(GenericSuccess);

// Update ABAC attribute (request body)
const UpdateAbacAttributeBody = {
	type: 'object',
	properties: {
		key: { type: 'string', minLength: 1, pattern: ATTRIBUTE_KEY_PATTERN },
		values: {
			type: 'array',
			items: { type: 'string', minLength: 1, pattern: ABAC_ATTRIBUTE_VALUE_PATTERN },
			minItems: 1,
			uniqueItems: true,
		},
	},
	additionalProperties: false,
	anyOf: [{ required: ['key'] }, { required: ['values'] }],
};

export const PUTAbacAttributeUpdateBodySchema = ajv.compile<IAbacAttributeDefinition>(UpdateAbacAttributeBody);

const AbacAttributeDefinition = {
	type: 'object',

	properties: {
		key: { type: 'string', minLength: 1, pattern: ATTRIBUTE_KEY_PATTERN },
		values: {
			type: 'array',
			items: { type: 'string', minLength: 1, pattern: ABAC_ATTRIBUTE_VALUE_PATTERN },
			minItems: 1,
			uniqueItems: true,
		},
	},
	required: ['key', 'values'],
	additionalProperties: false,
};

export const POSTAbacAttributeDefinitionSchema = ajv.compile<IAbacAttributeDefinition>(AbacAttributeDefinition);

const GetAbacAttributesQuery = {
	type: 'object',
	properties: {
		key: { type: 'string', minLength: 1, pattern: ATTRIBUTE_KEY_PATTERN },
		values: { type: 'string', minLength: 1, pattern: ABAC_ATTRIBUTE_VALUE_PATTERN },
		...paginationQueryProperties,
	},
	additionalProperties: false,
};

export const GETAbacAttributesQuerySchema = ajvQuery.compile<{ key?: string; values?: string; offset: number; count?: number }>(
	GetAbacAttributesQuery,
);

const AbacAttributeRecord = {
	type: 'object',
	properties: {
		_id: { type: 'string', minLength: 1 },
		key: { type: 'string', minLength: 1, pattern: ATTRIBUTE_KEY_PATTERN },
		values: {
			type: 'array',
			items: { type: 'string', minLength: 1, pattern: ABAC_ATTRIBUTE_VALUE_PATTERN },
			minItems: 1,
			uniqueItems: true,
		},
	},
	required: ['_id', 'key', 'values'],
	additionalProperties: false,
};

const GetAbacAttributesResponse = {
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		attributes: {
			type: 'array',
			items: AbacAttributeRecord,
		},
		...paginatedResponseProperties,
	},
	required: ['attributes', 'offset', 'count', 'total'],
	additionalProperties: false,
};

export const GETAbacAttributesResponseSchema = ajv.compile<{
	attributes: Pick<IAbacAttribute, '_id' | 'key' | 'values'>[];
	offset: number;
	count: number;
	total: number;
}>(GetAbacAttributesResponse);

const GetAbacAttributeKeysResponse = {
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		data: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					key: { type: 'string', minLength: 1 },
					label: { type: 'string', minLength: 1 },
				},
				required: ['key', 'label'],
				additionalProperties: false,
			},
		},
	},
	required: ['data'],
	additionalProperties: false,
};

export const GETAbacAttributeKeysResponseSchema = ajv.compile<{ data: { key: string; label: string }[] }>(GetAbacAttributeKeysResponse);

const GetAbacAssignableAttributesResponse = {
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		attributes: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					key: { type: 'string', minLength: 1 },
					values: { type: 'array', items: { type: 'string', minLength: 1 }, minItems: 1 },
					rule: { type: 'string', enum: ['allOf', 'anyOf', 'ordered', 'informative'] },
				},
				required: ['key', 'values'],
				additionalProperties: false,
			},
		},
		requiredKeys: { type: 'array', items: { type: 'string' } },
		policy: {
			type: 'object',
			properties: {
				name: { type: 'string' },
				version: { type: 'string' },
			},
			required: ['name'],
			additionalProperties: false,
		},
	},
	required: ['attributes', 'requiredKeys'],
	additionalProperties: false,
};

export const GETAbacAssignableAttributesResponseSchema = ajv.compile<{
	attributes: IAbacAssignableAttribute[];
	requiredKeys: string[];
	/** The security policy the attributes come from, when one is active */
	policy?: { name: string; version?: string };
}>(GetAbacAssignableAttributesResponse);

const GetAbacAssignableAttributesQuery = {
	type: 'object',
	properties: {
		rid: { type: 'string', minLength: 1 },
	},
	additionalProperties: false,
};

export const GETAbacAssignableAttributesQuerySchema = ajvQuery.compile<{ rid?: string }>(GetAbacAssignableAttributesQuery);

const GetAbacAttributeByIdResponse = {
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		_id: { type: 'string', minLength: 1 },
		key: { type: 'string', minLength: 1, pattern: ATTRIBUTE_KEY_PATTERN },
		values: {
			type: 'array',
			items: { type: 'string', minLength: 1, pattern: ABAC_ATTRIBUTE_VALUE_PATTERN },
			minItems: 1,
			uniqueItems: true,
		},
	},
	required: ['key', 'values'],
	additionalProperties: false,
};

export const GETAbacAttributeByIdResponseSchema = ajv.compile<{
	key: string;
	values: string[];
}>(GetAbacAttributeByIdResponse);

const GetAbacAttributeIsInUseResponse = {
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		inUse: { type: 'boolean' },
	},
	required: ['inUse'],
	additionalProperties: false,
};

export const GETAbacAttributeIsInUseResponseSchema = ajv.compile<{ inUse: boolean }>(GetAbacAttributeIsInUseResponse);

const GetAbacAuditEventsQuerySchemaObject = {
	type: 'object',
	properties: {
		start: { type: 'string', format: 'date-time', nullable: true },
		end: { type: 'string', format: 'date-time', nullable: true },
		...paginationQueryProperties,
		actor: {
			type: 'object',
			nullable: true,
			properties: {
				type: {
					type: 'string',
					nullable: true,
				},
				_id: {
					type: 'string',
					nullable: true,
				},
				username: {
					type: 'string',
					nullable: true,
				},
				ip: {
					type: 'string',
					nullable: true,
				},
				useragent: {
					type: 'string',
					nullable: true,
				},
				reason: {
					type: 'string',
					nullable: true,
				},
			},
		},
	},
	additionalProperties: false,
};

export const GETAbacAuditEventsQuerySchema = ajvQuery.compile<
	PaginatedRequest<{
		start?: string;
		end?: string;
		actor?: IAuditServerActor;
	}>
>(GetAbacAuditEventsQuerySchemaObject);

const GetAbacAuditEventsResponseSchemaObject = {
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		events: {
			type: 'array',
			items: {
				type: 'object',
			},
		},
		...paginatedResponseProperties,
	},
	required: ['events', 'count', 'offset', 'total'],
	additionalProperties: false,
};

export const GETAbacAuditEventsResponseSchema = ajv.compile<{
	events: (
		| IServerEvents['abac.action.performed']
		| IServerEvents['abac.attribute.changed']
		| IServerEvents['abac.object.attribute.changed']
		| IServerEvents['abac.object.attributes.removed']
		| IServerEvents['abac.attribute.store.switched']
		| IServerEvents['abac.membership.evaluated']
		| IServerEvents['abac.security.policy.changed']
		| IServerEvents['abac.object.security.labels.changed']
		| IServerEvents['abac.xmpp.peer.clearance.changed']
		| IServerEvents['abac.xmpp.message.refused']
	)[];
	count: number;
	offset: number;
	total: number;
}>(GetAbacAuditEventsResponseSchemaObject);

const PostRoomAbacAttributesBody = {
	type: 'object',
	properties: {
		attributes: {
			type: 'object',
			propertyNames: { type: 'string', pattern: ATTRIBUTE_KEY_PATTERN },
			maxProperties: MAX_ROOM_ATTRIBUTE_KEYS,
			additionalProperties: {
				type: 'array',
				items: { type: 'string', minLength: 1, pattern: ABAC_ATTRIBUTE_VALUE_PATTERN },
				maxItems: MAX_ROOM_ATTRIBUTE_VALUES,
				uniqueItems: true,
			},
		},
	},
	required: ['attributes'],
	additionalProperties: false,
};

export const POSTRoomAbacAttributesBodySchema = ajv.compile<{ attributes: Record<string, string[]> }>(PostRoomAbacAttributesBody);

export const PUTXmppPeerClearanceBodySchema = ajv.compile<{ attributes: Record<string, string[]> }>(PostRoomAbacAttributesBody);

const XmppPeerClearance = {
	type: 'object',
	properties: {
		_id: { type: 'string' },
		abacAttributes: { type: 'array', items: AbacAttributeDefinition },
		updatedBy: {
			type: 'object',
			properties: { _id: { type: 'string' }, username: { type: 'string' } },
			required: ['_id'],
			additionalProperties: false,
		},
		_updatedAt: { type: 'string' },
	},
	required: ['_id', 'abacAttributes', 'updatedBy'],
	additionalProperties: false,
};

export const GETXmppPeerClearancesQuerySchema = ajvQuery.compile<PaginatedRequest<{ filter?: string }>>({
	type: 'object',
	properties: {
		filter: { type: 'string' },
		...paginationQueryProperties,
	},
	additionalProperties: false,
});

export const GETXmppPeerClearancesResponseSchema = ajv.compile<PaginatedResult<{ peers: IXmppPeerClearance[] }>>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		peers: { type: 'array', items: XmppPeerClearance },
		...paginatedResponseProperties,
	},
	required: ['peers', 'count', 'offset', 'total'],
	additionalProperties: false,
});

export const PUTXmppPeerClearanceResponseSchema = ajv.compile<{ peer: IXmppPeerClearance }>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		peer: XmppPeerClearance,
	},
	required: ['peer'],
	additionalProperties: false,
});

const SecurityCategorySchema = {
	type: 'object',
	properties: {
		tagSetId: { type: 'string', minLength: 1 },
		tagType: { type: 'string', enum: ['restrictive', 'permissive', 'enumeratedRestrictive', 'enumeratedPermissive', 'informative'] },
		lacv: { type: 'string', minLength: 1 },
	},
	required: ['tagSetId', 'tagType', 'lacv'],
	additionalProperties: false,
};

export const SecurityLabelSchema = {
	type: 'object',
	properties: {
		policyId: { type: 'string', minLength: 1 },
		classification: { type: 'integer' },
		categories: { type: 'array', items: SecurityCategorySchema, maxItems: 256 },
	},
	required: ['policyId', 'classification', 'categories'],
	additionalProperties: false,
};

export const POSTRoomSecurityLabelsBodySchema = ajv.compile<IRoomSecurityLabels>({
	type: 'object',
	properties: {
		enabled: { type: 'boolean' },
		defaultLabel: SecurityLabelSchema,
	},
	required: ['enabled'],
	additionalProperties: false,
});

export const GETRoomSecurityLabelOptionsQuerySchema = ajvQuery.compile<{ for?: 'room' | 'sender' }>({
	type: 'object',
	properties: {
		for: { type: 'string', enum: ['room', 'sender'] },
	},
	additionalProperties: false,
});

export const GETRoomSecurityLabelOptionsResponseSchema = ajv.compile<{ options: SecurityLabelOptions }>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		options: { type: 'object' },
	},
	required: ['success', 'options'],
	additionalProperties: false,
});

export const GETRoomSecurityLabelMarkingResponseSchema = ajv.compile<{ label?: ISecurityLabel }>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		label: SecurityLabelSchema,
	},
	required: ['success'],
	additionalProperties: false,
});

export const POSTSecurityLabelDescribeBodySchema = ajv.compile<{ label: ISecurityLabel }>({
	type: 'object',
	properties: { label: SecurityLabelSchema },
	required: ['label'],
	additionalProperties: false,
});

const SecurityLabelDisplayMarkingSchema = {
	type: 'object',
	properties: { text: { type: 'string' }, fgcolor: { type: 'string' }, bgcolor: { type: 'string' } },
	required: ['text', 'fgcolor', 'bgcolor'],
	additionalProperties: false,
};

export const POSTSecurityLabelDescribeResponseSchema = ajv.compile<SecurityLabelDescription>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		valid: { type: 'boolean' },
		marking: SecurityLabelDisplayMarkingSchema,
		portionMarking: SecurityLabelDisplayMarkingSchema,
		details: {
			type: 'object',
			properties: {
				policyName: { type: 'string' },
				policyVersion: { type: 'string' },
				classification: {
					type: 'object',
					properties: { name: { type: 'string' }, color: { type: 'string' }, marking: { type: 'string' } },
					required: ['name', 'color', 'marking'],
					additionalProperties: false,
				},
				tags: {
					type: 'array',
					items: {
						type: 'object',
						properties: {
							name: { type: 'string' },
							tagType: {
								type: 'string',
								enum: ['restrictive', 'permissive', 'enumeratedRestrictive', 'enumeratedPermissive', 'informative'],
							},
							categories: { type: 'array', items: { type: 'string' } },
						},
						required: ['name', 'tagType', 'categories'],
						additionalProperties: false,
					},
				},
			},
			required: ['policyName', 'tags'],
			additionalProperties: false,
		},
	},
	required: ['success', 'valid', 'marking', 'portionMarking', 'details'],
	additionalProperties: false,
});

const PostAbacMembershipPreviewBody = {
	type: 'object',
	properties: {
		members: {
			type: 'array',
			items: { type: 'string', minLength: 1 },
			uniqueItems: true,
		},
		attributes: abacCreationAttributesSchema,
		excludeSelf: { type: 'boolean' },
	},
	required: ['members', 'attributes'],
	additionalProperties: false,
};

const MembershipVerdict = { type: 'string', enum: ['compliant', 'nonCompliant', 'inconclusive'] };

const PreviewCursor = {
	type: 'object',
	properties: {
		_id: { type: 'string', minLength: 1 },
		username: { type: 'string', minLength: 1 },
	},
	required: ['_id', 'username'],
	additionalProperties: false,
};

const PostAbacRoomMembershipPreviewBody = {
	type: 'object',
	properties: {
		rid: { type: 'string', minLength: 1 },
		attributes: PostRoomAbacAttributesBody.properties.attributes,
		filter: { type: 'string' },
		after: PreviewCursor,
		group: { type: 'string', enum: ['loses', 'retains'] },
	},
	required: ['rid', 'attributes'],
	additionalProperties: false,
};

type POSTAbacMembershipPreviewBody =
	| { members: string[]; attributes: Record<string, string[]>; excludeSelf?: boolean }
	| {
			rid: string;
			attributes: Record<string, string[]>;
			filter?: string;
			after?: AbacPreviewCursor;
			group?: AbacMembershipGroup;
	  };

export const POSTAbacMembershipPreviewBodySchema = ajv.compile<POSTAbacMembershipPreviewBody>({
	type: 'object',
	oneOf: [PostAbacMembershipPreviewBody, PostAbacRoomMembershipPreviewBody],
});

const PreviewMember = {
	type: 'object',
	properties: {
		_id: { type: 'string' },
		username: { type: 'string' },
		name: { type: 'string' },
	},
	required: ['_id'],
	additionalProperties: false,
};

const PostAbacMembershipPreviewResponse = {
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		compliant: { type: 'array', items: PreviewMember },
		nonCompliant: { type: 'array', items: PreviewMember },
		inconclusive: { type: 'array', items: PreviewMember },
		creator: { type: 'string', enum: ['compliant', 'nonCompliant', 'inconclusive'] },
	},
	required: ['success', 'compliant', 'nonCompliant', 'inconclusive', 'creator'],
	additionalProperties: false,
};

const PostAbacRoomMembershipPreviewResponse = {
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		members: {
			type: 'array',
			items: {
				...PreviewMember,
				properties: { ...PreviewMember.properties, verdict: MembershipVerdict, roles: { type: 'array', items: { type: 'string' } } },
				required: ['_id', 'verdict'],
			},
		},
		count: { type: 'integer', minimum: 0 },
		checked: { type: 'integer', minimum: 0 },
		total: { type: 'integer', minimum: 0 },
		next: PreviewCursor,
		editor: MembershipVerdict,
	},
	required: ['success', 'members', 'count', 'checked'],
	additionalProperties: false,
};

export const POSTAbacMembershipPreviewResponseSchema = ajv.compile<IAbacMembershipPreview | IAbacRoomMembershipPreview>({
	type: 'object',
	oneOf: [PostAbacMembershipPreviewResponse, PostAbacRoomMembershipPreviewResponse],
});

const PostSingleRoomAbacAttributeBody = {
	type: 'object',
	properties: {
		values: {
			type: 'array',
			items: { type: 'string', minLength: 1, pattern: ABAC_ATTRIBUTE_VALUE_PATTERN },
			minItems: 1,
			maxItems: MAX_ROOM_ATTRIBUTE_VALUES,
			uniqueItems: true,
		},
	},
	required: ['values'],
	additionalProperties: false,
};

export const POSTSingleRoomAbacAttributeBodySchema = ajv.compile<{ values: string[] }>(PostSingleRoomAbacAttributeBody);

const PutRoomAbacAttributeValuesBody = {
	type: 'object',
	properties: {
		values: {
			type: 'array',
			items: { type: 'string', minLength: 1, pattern: ABAC_ATTRIBUTE_VALUE_PATTERN },
			minItems: 1,
			maxItems: MAX_ROOM_ATTRIBUTE_VALUES,
			uniqueItems: true,
		},
	},
	required: ['values'],
	additionalProperties: false,
};

export const PUTRoomAbacAttributeValuesBodySchema = ajv.compile<{ values: string[] }>(PutRoomAbacAttributeValuesBody);

const GenericError = {
	type: 'object',
	properties: {
		success: {
			type: 'boolean',
		},
		message: {
			type: 'string',
		},
	},
};

const PostAbacUsersSyncBody = {
	type: 'object',
	properties: {
		usernames: {
			type: 'array',
			items: { type: 'string', minLength: 1 },
			minItems: 1,
			maxItems: MAX_USERS_SYNC_ITEMS,
			uniqueItems: true,
		},
		ids: {
			type: 'array',
			items: { type: 'string', minLength: 1 },
			minItems: 1,
			maxItems: MAX_USERS_SYNC_ITEMS,
			uniqueItems: true,
		},
		emails: {
			type: 'array',
			items: { type: 'string', minLength: 1 },
			minItems: 1,
			maxItems: MAX_USERS_SYNC_ITEMS,
			uniqueItems: true,
		},
		ldapIds: {
			type: 'array',
			items: { type: 'string', minLength: 1 },
			minItems: 1,
			maxItems: MAX_USERS_SYNC_ITEMS,
			uniqueItems: true,
		},
	},
	additionalProperties: false,
	anyOf: [{ required: ['usernames'] }, { required: ['ids'] }, { required: ['emails'] }, { required: ['ldapIds'] }],
};

export const POSTAbacUsersSyncBodySchema = ajv.compile<{
	usernames?: string[];
	ids?: string[];
	emails?: string[];
	ldapIds?: string[];
}>(PostAbacUsersSyncBody);

export const GenericErrorSchema = ajv.compile<{ success: boolean; message: string }>(GenericError);

export const GETAbacPdpHealthResponseSchema = ajv.compile<{
	available: boolean;
	message: string;
}>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		available: { type: 'boolean' },
		message: { type: 'string' },
	},
	required: ['success', 'available', 'message'],
	additionalProperties: false,
});

export const GETAbacPdpHealthErrorResponseSchema = ajv.compile<{ available: boolean; message: string }>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [false] },
		available: { type: 'boolean', enum: [false] },
		message: { type: 'string' },
	},
	required: ['success', 'available', 'message'],
	additionalProperties: false,
});

const GETAbacRoomsListQuerySchema = {
	type: 'object',
	properties: {
		filter: { type: 'string', minLength: 1 },
		filterType: { type: 'string', enum: ['all', 'roomName', 'attribute', 'value'] },
		...paginationQueryProperties,
	},
	additionalProperties: false,
};

type GETAbacRoomsListQuery = PaginatedRequest<{ filter?: string; filterType?: 'all' | 'roomName' | 'attribute' | 'value' }>;

export const GETAbacRoomsListQueryValidator = ajvQuery.compile<GETAbacRoomsListQuery>(GETAbacRoomsListQuerySchema);

export const GETAbacRoomsResponseSchema = {
	type: 'object',
	properties: {
		success: {
			type: 'boolean',
			enum: [true],
		},
		rooms: {
			type: 'array',
			items: { type: 'object' },
		},
		...paginatedResponseProperties,
	},
	required: ['rooms', 'offset', 'count', 'total'],
	additionalProperties: false,
};

type GETAbacRoomsResponse = PaginatedResult<{
	rooms: Array<IRoom & IRoomAbacRedaction>;
}>;

export const GETAbacRoomsResponseValidator = ajv.compile<GETAbacRoomsResponse>(GETAbacRoomsResponseSchema);

const SecurityPolicySummary = {
	type: 'object',
	properties: {
		id: { type: 'string' },
		name: { type: 'string' },
		version: { type: 'string' },
		schemaVersion: { type: 'string' },
		classifications: { type: 'integer' },
		tagSets: { type: 'integer' },
		categories: { type: 'integer' },
		markings: { type: 'integer' },
	},
	required: ['id', 'name', 'classifications', 'tagSets', 'categories', 'markings'],
	additionalProperties: false,
};

const SecurityPolicyDescription = {
	type: 'object',
	properties: {
		classifications: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					lacv: { type: 'integer' },
					name: { type: 'string' },
					marking: { type: 'string' },
					shortMarking: { type: 'string' },
					color: { type: 'string' },
				},
				required: ['lacv', 'name', 'marking', 'shortMarking', 'color'],
				additionalProperties: false,
			},
		},
		categories: {
			type: 'array',
			items: {
				type: 'object',
				properties: { name: { type: 'string' }, tagType: { type: 'string' }, values: { type: 'integer' } },
				required: ['name', 'tagType', 'values'],
				additionalProperties: false,
			},
		},
		markingLanguages: { type: 'array', items: { type: 'string' } },
		markingForms: { type: 'array', items: { type: 'string', enum: ['full', 'short'] } },
	},
	required: ['classifications', 'categories', 'markingLanguages', 'markingForms'],
	additionalProperties: false,
};

export const POSTAbacSecurityPolicyBodySchema = ajv.compile<{ xml: string; fileName?: string }>({
	type: 'object',
	properties: {
		xml: { type: 'string', minLength: 1 },
		fileName: { type: 'string', minLength: 1, maxLength: 255 },
	},
	required: ['xml'],
	additionalProperties: false,
});

export const POSTAbacSecurityPolicyCheckResponseSchema = ajv.compile<AbacSecurityPolicyCheck>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		ok: { type: 'boolean' },
		summary: SecurityPolicySummary,
		description: SecurityPolicyDescription,
		warnings: {
			type: 'array',
			items: {
				type: 'object',
				properties: { code: { type: 'string' }, count: { type: 'integer' }, message: { type: 'string' } },
				required: ['code', 'count', 'message'],
				additionalProperties: false,
			},
		},
		error: {
			type: 'object',
			properties: { code: { type: 'string' }, message: { type: 'string' }, line: { type: 'integer' } },
			required: ['code', 'message'],
			additionalProperties: false,
		},
	},
	required: ['success', 'ok'],
	additionalProperties: false,
});

export const POSTAbacSecurityPolicyResponseSchema = ajv.compile<{
	summary: AbacSecurityPolicySummary;
	removedValues: IAbacAttributeDefinition[];
}>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		summary: SecurityPolicySummary,
		removedValues: {
			type: 'array',
			items: {
				type: 'object',
				properties: { key: { type: 'string' }, values: { type: 'array', items: { type: 'string' } } },
				required: ['key', 'values'],
				additionalProperties: false,
			},
		},
	},
	required: ['success', 'summary', 'removedValues'],
	additionalProperties: false,
});

export const GETAbacSecurityPolicyResponseSchema = ajv.compile<{ policy: Omit<IAbacSecurityPolicy, 'xml'> | null }>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		policy: { anyOf: [{ type: 'object' }, { type: 'null' }] },
	},
	required: ['success', 'policy'],
	additionalProperties: false,
});
