import type {
	ILivechatAgent,
	ILivechatDepartment,
	ILivechatDepartmentAgents,
	ILivechatTag,
	ILivechatVisitor,
	ILivechatVisitorDTO,
	IMessage,
	IOmnichannelRoom,
	IRoom,
	ILivechatCustomField,
	IOmnichannelSystemMessage,
	Serialized,
	LivechatDepartmentDTO,
	ILivechatTriggerCondition,
	ILivechatTriggerAction,
	ILivechatContact,
	IUser,
	OmichannelRoutingConfig,
} from '@rocket.chat/core-typings';
import { ILivechatAgentStatus, UserStatus } from '@rocket.chat/core-typings';

import type { PaginatedRequest } from '../helpers/PaginatedRequest';
import type { PaginatedResult } from '../helpers/PaginatedResult';
import { ajv, ajvQuery } from './Ajv';
import { paginationQueryProperties } from './pagination';

type booleanString = 'true' | 'false';

type LivechatVisitorsInfo = {
	visitorId: string;
};

const LivechatVisitorsInfoSchema = {
	type: 'object',
	properties: {
		visitorId: {
			type: 'string',
			description: 'The visitor ID.',
		},
	},
	required: ['visitorId'],
	additionalProperties: false,
};

export const isLivechatVisitorsInfoProps = ajvQuery.compile<LivechatVisitorsInfo>(LivechatVisitorsInfoSchema);

type LivechatRoomOnHold = {
	roomId: IRoom['_id'];
};

const LivechatRoomOnHoldSchema = {
	type: 'object',
	properties: {
		roomId: {
			type: 'string',
		},
	},
	required: ['roomId'],
	additionalProperties: false,
};

export const isLivechatRoomOnHoldProps = ajv.compile<LivechatRoomOnHold>(LivechatRoomOnHoldSchema);

type LivechatRoomResumeOnHold = {
	roomId: IRoom['_id'];
};

const LivechatRoomResumeOnHoldSchema = {
	type: 'object',
	properties: {
		roomId: {
			type: 'string',
		},
	},
	required: ['roomId'],
	additionalProperties: false,
};

export const isLivechatRoomResumeOnHoldProps = ajv.compile<LivechatRoomResumeOnHold>(LivechatRoomResumeOnHoldSchema);

type LivechatDepartmentId = {
	onlyMyDepartments?: booleanString;
	includeAgents?: booleanString;
};

const LivechatDepartmentIdSchema = {
	type: 'object',
	properties: {
		onlyMyDepartments: {
			type: 'string',
			enum: ['true', 'false'],
			nullable: true,
			description: 'Set to `true` to only return the department if it is one the caller is an agent of.',
		},
		includeAgents: {
			type: 'string',
			enum: ['true', 'false'],
			nullable: true,
			description:
				'If agents should be included in the result. By default, the value is true and the list of agents is returned. The agents field will only be returned if the user has the `view-livechat-departments` permission.',
		},
	},
	additionalProperties: false,
};

export const isLivechatDepartmentIdProps = ajvQuery.compile<LivechatDepartmentId>(LivechatDepartmentIdSchema);

type LivechatDepartmentAutocomplete = {
	selector: string;
	onlyMyDepartments?: booleanString;
	showArchived?: booleanString;
};

const LivechatDepartmentAutocompleteSchema = {
	type: 'object',
	properties: {
		selector: {
			type: 'string',
			minLength: 1,
			description: 'A JSON string containing the search `term` and an optional array of department IDs to exclude in `exceptions`.',
		},
		onlyMyDepartments: {
			type: 'string',
			enum: ['true', 'false'],
			nullable: true,
			description: 'Only displays the departments that you are assigned to. The value can be boolean `true` or `false`',
		},
		showArchived: {
			type: 'string',
			enum: ['true', 'false'],
			nullable: true,
			description: 'The result includes archived departments. The value can be Boolean `true` or `false`.',
		},
	},
	required: ['selector'],
	additionalProperties: false,
};

export const isLivechatDepartmentAutocompleteProps = ajvQuery.compile<LivechatDepartmentAutocomplete>(LivechatDepartmentAutocompleteSchema);

type LivechatDepartmentDepartmentIdAgentsGET = PaginatedRequest;

const LivechatDepartmentDepartmentIdAgentsGETSchema = {
	type: 'object',
	properties: {
		...paginationQueryProperties,
		sort: {
			type: 'string',
			description:
				'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
	},
	required: [],
	additionalProperties: false,
};

export const isLivechatDepartmentDepartmentIdAgentsGETProps = ajvQuery.compile<LivechatDepartmentDepartmentIdAgentsGET>(
	LivechatDepartmentDepartmentIdAgentsGETSchema,
);

type LivechatDepartmentDepartmentIdAgentsPOST = {
	upsert: { agentId: string; username: string; name?: string; count?: number; order?: number }[];
	remove: { agentId: string; username: string; name?: string; count?: number; order?: number }[];
};

const LivechatDepartmentDepartmentIdAgentsPOSTSchema = {
	type: 'object',
	properties: {
		upsert: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					agentId: {
						type: 'string',
					},
					username: {
						type: 'string',
					},
					name: { type: 'string' },
					count: {
						type: 'integer',
					},
					order: {
						type: 'integer',
					},
				},
				required: ['agentId', 'username'],
				additionalProperties: false,
			},
		},
		remove: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					agentId: {
						type: 'string',
					},
					username: {
						type: 'string',
					},
					name: {
						type: 'string',
					},
					count: {
						type: 'integer',
					},
					order: {
						type: 'integer',
					},
					departmentEnabled: { type: 'boolean' },
					departmentId: { type: 'string' },
					_id: { type: 'string' },
					_updatedAt: { type: 'string' },
				},
				required: ['agentId', 'username'],
				additionalProperties: false,
			},
		},
	},
	required: ['upsert', 'remove'],
	additionalProperties: false,
};

export const isLivechatDepartmentDepartmentIdAgentsPOSTProps = ajv.compile<LivechatDepartmentDepartmentIdAgentsPOST>(
	LivechatDepartmentDepartmentIdAgentsPOSTSchema,
);

type LivechatVisitorTokenGet = {
	token: string;
};

const LivechatVisitorTokenGetSchema = {
	type: 'object',
	properties: {
		token: {
			type: 'string',
		},
	},
	required: ['token'],
	additionalProperties: false,
};

export const isLivechatVisitorTokenGetProps = ajvQuery.compile<LivechatVisitorTokenGet>(LivechatVisitorTokenGetSchema);

type LivechatVisitorTokenDelete = {
	token: string;
};

const LivechatVisitorTokenDeleteSchema = {
	type: 'object',
	properties: {
		token: {
			type: 'string',
		},
	},
	required: ['token'],
	additionalProperties: false,
};

export const isLivechatVisitorTokenDeleteProps = ajv.compile<LivechatVisitorTokenDelete>(LivechatVisitorTokenDeleteSchema);

type LivechatVisitorTokenRoom = {
	token: string;
};

const LivechatVisitorTokenRoomSchema = {
	type: 'object',
	properties: {
		token: {
			type: 'string',
		},
	},
	required: ['token'],
	additionalProperties: false,
};

export const isLivechatVisitorTokenRoomProps = ajv.compile<LivechatVisitorTokenRoom>(LivechatVisitorTokenRoomSchema);

type LivechatVisitorStatus = {
	token: string;
	status: string;
};

const LivechatVisitorStatusSchema = {
	type: 'object',
	properties: {
		token: {
			type: 'string',
		},
		status: {
			type: 'string',
			enum: Object.values(UserStatus),
		},
	},
	required: ['token', 'status'],
	additionalProperties: false,
};

export const isLivechatVisitorStatusProps = ajv.compile<LivechatVisitorStatus>(LivechatVisitorStatusSchema);

type POSTLivechatVisitor = {
	visitor: ILivechatVisitorDTO;
};

const POSTLivechatVisitorSchema = {
	type: 'object',
	properties: {
		visitor: {
			type: 'object',
			properties: {
				token: { type: 'string' },
				name: { type: 'string', nullable: true },
				email: { type: 'string', nullable: true },
				department: { type: 'string', nullable: true },
				phone: { type: 'string', nullable: true },
				username: { type: 'string', nullable: true },
				customFields: {
					type: 'array',
					nullable: true,
					items: {
						type: 'object',
						properties: {
							key: { type: 'string' },
							value: { type: 'string' },
							overwrite: { type: 'boolean' },
						},
						required: ['key', 'value', 'overwrite'],
						additionalProperties: true,
					},
				},
			},
			required: ['token'],
			additionalProperties: true,
		},
	},
	required: ['visitor'],
	additionalProperties: false,
};

export const isPOSTLivechatVisitorProps = ajv.compile<POSTLivechatVisitor>(POSTLivechatVisitorSchema);

type LiveChatRoomJoin = {
	roomId: string;
};

const LiveChatRoomJoinSchema = {
	type: 'object',
	properties: {
		roomId: {
			type: 'string',
			description: 'The room ID that you want to join.',
		},
	},
	required: ['roomId'],
	additionalProperties: false,
};

export const isLiveChatRoomJoinProps = ajv.compile<LiveChatRoomJoin>(LiveChatRoomJoinSchema);

type LiveChatRoomForward = {
	roomId: string;
	userId?: string;
	departmentId?: string;
	comment?: string;
	clientAction?: boolean;
};

const LiveChatRoomForwardSchema = {
	type: 'object',
	properties: {
		roomId: {
			type: 'string',
		},
		userId: {
			type: 'string',
			nullable: true,
		},
		departmentId: {
			type: 'string',
			nullable: true,
		},
		comment: {
			type: 'string',
			nullable: true,
		},
		clientAction: {
			type: 'boolean',
			nullable: true,
		},
	},
	required: ['roomId'],
	additionalProperties: false,
};

export const isLiveChatRoomForwardProps = ajv.compile<LiveChatRoomForward>(LiveChatRoomForwardSchema);

type LiveChatRoomSaveInfo = {
	guestData: {
		_id: string;
		name?: string;
		email?: string;
		phone?: string;
		livechatData?: { [k: string]: string };
	};
	roomData: {
		_id: string;
		topic?: string;
		tags?: string[];
		livechatData?: { [k: string]: string };
		// For priority and SLA, if the value is blank (ie ""), then system will remove the priority or SLA from the room
		priorityId?: string;
		slaId?: string;
	};
};

const LiveChatRoomSaveInfoSchema = {
	type: 'object',
	properties: {
		guestData: {
			type: 'object',
			properties: {
				_id: {
					type: 'string',
				},
				name: {
					type: 'string',
					nullable: true,
				},
				email: {
					type: 'string',
					nullable: true,
				},
				phone: {
					type: 'string',
					nullable: true,
				},
				livechatData: {
					type: 'object',
					patternProperties: {
						'.*': {
							type: 'string',
						},
					},
					nullable: true,
				},
			},
			required: ['_id'],
			additionalProperties: false,
		},
		roomData: {
			type: 'object',
			properties: {
				_id: {
					type: 'string',
				},
				topic: {
					type: 'string',
					nullable: true,
				},
				tags: {
					type: 'array',
					items: {
						type: 'string',
					},
					nullable: true,
				},
				livechatData: {
					type: 'object',
					nullable: true,
				},
				priorityId: {
					type: 'string',
					nullable: true,
				},
				slaId: {
					type: 'string',
					nullable: true,
				},
			},
			required: ['_id'],
			additionalProperties: false,
		},
	},
	required: ['guestData', 'roomData'],
	additionalProperties: false,
};

export const isLiveChatRoomSaveInfoProps = ajv.compile<LiveChatRoomSaveInfo>(LiveChatRoomSaveInfoSchema);

type LivechatMonitorsListProps = PaginatedRequest<{ text?: string }>;

const LivechatMonitorsListSchema = {
	type: 'object',
	properties: {
		text: {
			type: 'string',
			nullable: true,
			description: 'Filter the result with the text.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description:
				'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
	},
	additionalProperties: false,
};

export const isLivechatMonitorsListProps = ajvQuery.compile<LivechatMonitorsListProps>(LivechatMonitorsListSchema);

type POSTLivechatMonitorCreateRequest = {
	username: string;
};

const POSTLivechatMonitorCreateRequestSchema = {
	type: 'object',
	properties: {
		username: {
			type: 'string',
		},
	},
	required: ['username'],
	additionalProperties: false,
};

export const isPOSTLivechatMonitorCreateRequest = ajv.compile<POSTLivechatMonitorCreateRequest>(POSTLivechatMonitorCreateRequestSchema);

type POSTLivechatMonitorsCreateSuccess = Pick<IUser, '_id' | 'username' | 'roles'>;

const POSTLivechatMonitorsCreateSuccessSchema = {
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		_id: { type: 'string' },
		username: { type: 'string' },
		roles: { type: 'array', items: { type: 'string' } },
	},
	additionalProperties: false,
};

export const POSTLivechatMonitorsCreateSuccessResponse = ajv.compile<POSTLivechatMonitorsCreateSuccess>(
	POSTLivechatMonitorsCreateSuccessSchema,
);

type POSTLivechatMonitorsDeleteRequest = {
	username: string;
};

const POSTLivechatMonitorsDeleteRequestSchema = {
	type: 'object',
	properties: {
		username: {
			type: 'string',
		},
	},
	required: ['username'],
	additionalProperties: false,
};

export const isPOSTLivechatMonitorsDeleteRequest = ajv.compile<POSTLivechatMonitorsDeleteRequest>(POSTLivechatMonitorsDeleteRequestSchema);

const POSTLivechatMonitorsDeleteSuccessSchema = {
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
	},
	required: ['success'],
	additionalProperties: false,
};

export const POSTLivechatMonitorsDeleteSuccessResponse = ajv.compile<void>(POSTLivechatMonitorsDeleteSuccessSchema);

type POSTLivechatTagsSaveParams = {
	_id?: string;
	tagData: {
		name: string;
		description?: string;
	};
	tagDepartments?: string[];
};

const POSTLivechatTagsSaveParamsSchema = {
	type: 'object',
	properties: {
		_id: {
			type: 'string',
			nullable: true,
		},
		tagData: {
			type: 'object',
			properties: {
				name: {
					type: 'string',
				},
				description: {
					type: 'string',
				},
			},
		},
		tagDepartments: {
			type: 'array',
			items: {
				type: 'string',
			},
			minItems: 1,
			nullable: true,
		},
	},
	required: ['tagData'],
	additionalProperties: false,
};

export const isPOSTLivechatTagsSaveParams = ajv.compile<POSTLivechatTagsSaveParams>(POSTLivechatTagsSaveParamsSchema);

const POSTLivechatTagsSaveSuccessResponseSchema = {
	type: 'object',
	properties: {
		_id: {
			type: 'string',
		},
		name: {
			type: 'string',
		},
		description: {
			type: 'string',
		},
		numDepartments: {
			type: 'number',
		},
		departments: {
			type: 'array',
			items: {
				type: 'string',
			},
		},
		success: {
			type: 'boolean',
			enum: [true],
		},
	},
	required: ['_id', 'name', 'description', 'numDepartments', 'departments', 'success'],
	additionalProperties: false,
};

export const POSTLivechatTagsSaveSuccessResponse = ajv.compile<Omit<ILivechatTag, '_updatedAt'>>(POSTLivechatTagsSaveSuccessResponseSchema);

type POSTLivechatTagsDeleteParams = {
	id: string;
};

const POSTLivechatTagsDeleteSchema = {
	type: 'object',
	properties: {
		id: {
			type: 'string',
		},
	},
	required: ['id'],
	additionalProperties: false,
};

export const isPOSTLivechatTagsDeleteParams = ajv.compile<POSTLivechatTagsDeleteParams>(POSTLivechatTagsDeleteSchema);

const POSTLivechatTagsDeleteSuccessResponseSchema = {
	type: 'object',
	properties: {
		success: {
			type: 'boolean',
			enum: [true],
		},
	},
	additionalProperties: false,
};

export const POSTLivechatTagsDeleteSuccessResponse = ajv.compile<void>(POSTLivechatTagsDeleteSuccessResponseSchema);

type LivechatTagsListProps = PaginatedRequest<{ text?: string; viewAll?: 'true' | 'false'; department?: string }, 'name'>;

const LivechatTagsListSchema = {
	type: 'object',
	properties: {
		text: {
			type: 'string',
			description: 'Filter the search result with the text.',
		},
		department: {
			type: 'string',
			nullable: true,
			description: 'Enter the department ID.',
		},
		viewAll: {
			type: 'string',
			nullable: true,
			enum: ['true', 'false'],
			description: 'Select whether you want to view all tags.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description: `Sort tags in ascending (\`1\`) or descending (\`-1\`) order. The options are:
 * \`name\`: Sort by tag name. \`sort={"name": 1}\` (default) or \`sort={"name": -1}\`
 * \`description\`: Sort by tag description. \`sort={"description": 1}\` or \`sort={"description": -1}\`
 * \`numDepartments\`: Sort by number of departments associated with the tag.
 * \`_createdAt\`: Sort by date of tag creation.
 * \`_updatedAt\`: Sort by the update timestamp.`,
		},
	},
	additionalProperties: false,
};

export const isLivechatTagsListProps = ajvQuery.compile<LivechatTagsListProps>(LivechatTagsListSchema);

type LivechatDepartmentProps = PaginatedRequest<{
	text?: string;
	onlyMyDepartments?: booleanString;
	enabled?: booleanString;
	excludeDepartmentId?: string;
	showArchived?: booleanString;
}>;

const LivechatDepartmentSchema = {
	type: 'object',
	properties: {
		text: {
			type: 'string',
			nullable: true,
			description: 'Text used to filter the departments.',
		},
		onlyMyDepartments: {
			type: 'string',
			enum: ['true', 'false'],
			nullable: true,
			description:
				'Set to `true` to only list the departments that you are an agent of or whose unit you monitor. It has no effect for admins and Omnichannel managers, or when the workspace has no units.',
		},
		enabled: {
			type: 'string',
			nullable: true,
			description:
				'Not used by `livechat/departments/archived`. Filter the result to only show enabled departments. The value can be boolean true or false.',
		},
		excludeDepartmentId: {
			type: 'string',
			nullable: true,
			description: 'The department ID that you want to exclude from the result.',
		},
		showArchived: {
			type: 'string',
			nullable: true,
			description:
				'Not used by `livechat/departments/archived`. You can include the archived departments in the result. The value can be boolean true or false.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description:
				'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
	},
	additionalProperties: false,
};

export const isGETLivechatDepartmentProps = ajvQuery.compile<LivechatDepartmentProps>(LivechatDepartmentSchema);

type POSTLivechatDepartmentProps = {
	department: LivechatDepartmentDTO;
	agents?: { agentId: string; count?: number; order?: number }[];
	departmentUnit?: { _id?: string };
};

const LivechatDepartmentDataSchema = {
	type: 'object',
	properties: {
		enabled: {
			type: 'boolean',
		},
		name: {
			type: 'string',
		},
		description: {
			type: 'string',
		},
		showOnRegistration: {
			type: 'boolean',
		},
		showOnOfflineForm: {
			type: 'boolean',
		},
		requestTagBeforeClosingChat: {
			type: 'boolean',
		},
		chatClosingTags: {
			type: 'array',
			items: {
				type: 'string',
			},
		},
		fallbackForwardDepartment: {
			type: 'string',
		},
		email: {
			type: 'string',
		},
		departmentsAllowedToForward: {
			type: 'array',
			items: {
				type: 'string',
			},
		},
		allowReceiveForwardOffline: {
			type: 'boolean',
		},
	},
	required: ['name', 'email', 'enabled', 'showOnRegistration', 'showOnOfflineForm'],
	additionalProperties: { type: ['string', 'integer', 'boolean'] },
};

const POSTLivechatDepartmentSchema = {
	type: 'object',
	properties: {
		department: LivechatDepartmentDataSchema,
		agents: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					agentId: {
						type: 'string',
					},
					count: {
						type: 'integer',
						nullable: true,
					},
					order: {
						type: 'integer',
						nullable: true,
					},
				},
				required: ['agentId'],
				additionalProperties: false,
			},
			nullable: true,
		},
		departmentUnit: {
			type: 'object',
			properties: {
				_id: {
					type: 'string',
				},
			},
			additionalProperties: false,
		},
	},
	required: ['department'],
	additionalProperties: false,
};

export const isPOSTLivechatDepartmentProps = ajv.compile<POSTLivechatDepartmentProps>(POSTLivechatDepartmentSchema);

type PUTLivechatDepartmentProps = {
	department: LivechatDepartmentDTO;
	agents?: Pick<ILivechatDepartmentAgents, 'agentId' | 'count' | 'order' | 'username'>[] | null;
	departmentUnit?: { _id?: string } | null;
};

const PUTLivechatDepartmentSchema = {
	type: 'object',
	properties: {
		department: LivechatDepartmentDataSchema,
		agents: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					agentId: {
						type: 'string',
					},
					username: {
						type: 'string',
						nullable: true,
					},
					count: {
						type: 'integer',
						nullable: true,
					},
					order: {
						type: 'integer',
						nullable: true,
					},
				},
				required: ['agentId'],
				additionalProperties: true,
			},
			nullable: true,
		},
		departmentUnit: {
			type: 'object',
			properties: {
				_id: {
					type: 'string',
				},
			},
			additionalProperties: false,
			nullable: true,
		},
	},
	required: ['department'],
	additionalProperties: false,
};

export const isPUTLivechatDepartmentProps = ajv.compile<PUTLivechatDepartmentProps>(PUTLivechatDepartmentSchema);

type LivechatDepartmentsAvailableByUnitIdProps = PaginatedRequest<{ text: string; onlyMyDepartments?: 'true' | 'false' }>;

const LivechatDepartmentsAvailableByUnitIdSchema = {
	type: 'object',
	properties: {
		text: {
			type: 'string',
		},
		onlyMyDepartments: {
			type: 'string',
			enum: ['true', 'false'],
			nullable: true,
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
		},
	},
	required: ['text'],
	additionalProperties: false,
};

export const isLivechatDepartmentsAvailableByUnitIdProps = ajvQuery.compile<LivechatDepartmentsAvailableByUnitIdProps>(
	LivechatDepartmentsAvailableByUnitIdSchema,
);

type LivechatDepartmentsByUnitProps = PaginatedRequest<{ text: string }>;

const LivechatDepartmentsByUnitSchema = {
	type: 'object',
	properties: {
		text: {
			type: 'string',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
		},
	},
	required: ['text'],
	additionalProperties: false,
};

export const isLivechatDepartmentsByUnitProps = ajvQuery.compile<LivechatDepartmentsByUnitProps>(LivechatDepartmentsByUnitSchema);

type LivechatDepartmentsByUnitIdProps = PaginatedRequest;

const LivechatDepartmentsByUnitIdSchema = {
	type: 'object',
	properties: {
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
		},
	},
	required: ['text'],
	additionalProperties: false,
};

export const isLivechatDepartmentsByUnitIdProps = ajvQuery.compile<LivechatDepartmentsByUnitIdProps>(LivechatDepartmentsByUnitIdSchema);

type LivechatUsersManagerGETProps = PaginatedRequest<{
	text?: string;
	onlyAvailable?: boolean;
	excludeId?: string;
	showIdleAgents?: boolean;
}>;

const LivechatUsersManagerGETSchema = {
	type: 'object',
	properties: {
		text: {
			type: 'string',
			nullable: true,
			description: 'Enter the text you want to filter the search result with.',
		},
		onlyAvailable: {
			type: 'boolean',
			nullable: true,
			description:
				'When set to `true`, it only list agents whose [livechat status](https://docs.rocket.chat/docs/omnichannel-users#edit-agent) (`statusLivechat`) is `available`.',
		},
		excludeId: {
			type: 'string',
			nullable: true,
			description: 'The ID of a specific agent to exclude from the list.',
		},
		showIdleAgents: {
			type: 'boolean',
			nullable: true,
			description:
				'When set to `false`, offline agents will be excluded from the response. This filter does not apply to bots. All bot agents will be returned in the response.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description:
				'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
	},
	required: [],
	additionalProperties: false,
};

export const isLivechatUsersManagerGETProps = ajvQuery.compile<LivechatUsersManagerGETProps>(LivechatUsersManagerGETSchema);

type LivechatUsersManagerPOSTProps = PaginatedRequest<{ username: string }>;

const LivechatUsersManagerPOSTSchema = {
	type: 'object',
	properties: {
		username: {
			type: 'string',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
		},
	},
	required: ['username'],
	additionalProperties: false,
};

export const isLivechatUsersManagerPOSTProps = ajv.compile<LivechatUsersManagerPOSTProps>(LivechatUsersManagerPOSTSchema);

type LivechatQueueProps = {
	agentId?: string;
	includeOfflineAgents?: booleanString;
	departmentId?: string;
	offset: number;
	count: number;
	sort: string;
};

const LivechatQueuePropsSchema = {
	type: 'object',
	properties: {
		agentId: {
			type: 'string',
			nullable: true,
		},
		includeOfflineAgents: {
			type: 'string',
			nullable: true,
		},
		departmentId: {
			type: 'string',
			nullable: true,
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
		},
	},
	required: ['count', 'offset', 'sort'],
	additionalProperties: false,
};

export const isLivechatQueueProps = ajvQuery.compile<LivechatQueueProps>(LivechatQueuePropsSchema);

type CannedResponsesProps = PaginatedRequest<{
	scope?: string;
	departmentId?: string;
	text?: string;
	shortcut?: string;
	tags?: string[];
	createdBy?: string;
}>;

const CannedResponsesPropsSchema = {
	type: 'object',
	properties: {
		scope: {
			type: 'string',
			nullable: true,
			description: 'The scope of the canned response. It can either be `global`, `user`, or `department`.',
		},
		departmentId: {
			type: 'string',
			nullable: true,
			description: 'The department ID where the canned response belongs to. It is required if the `scope` is `department`.',
		},
		shortcut: {
			type: 'string',
			nullable: true,
			description: 'The shortcut to trigger the message snippet.',
		},
		tags: {
			type: 'array',
			items: {
				type: 'string',
			},
			nullable: true,
			description: 'The tags for your canned response.',
		},
		createdBy: {
			type: 'string',
			nullable: true,
			description: 'The user ID who created the canned response.',
		},
		text: {
			type: 'string',
			nullable: true,
			description: 'The message snippet.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description:
				'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
	},
	additionalProperties: false,
};

export const isCannedResponsesProps = ajvQuery.compile<CannedResponsesProps>(CannedResponsesPropsSchema);

type LivechatCustomFieldsProps = PaginatedRequest<{ text?: string }>;

const LivechatCustomFieldsSchema = {
	type: 'object',
	properties: {
		text: {
			type: 'string',
			nullable: true,
			description: 'Enter the text to filter the search result.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description:
				'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
	},
	additionalProperties: false,
};

export const isLivechatCustomFieldsProps = ajvQuery.compile<LivechatCustomFieldsProps>(LivechatCustomFieldsSchema);

export type LivechatRoomsProps = {
	roomName?: string;
	offset?: number;
	createdAt?: string;
	open?: boolean;
	agents?: string[];
	closedAt?: string;
	departmentId?: string;
	tags?: string[];
	customFields?: string;
	onhold?: boolean;
};

export type ContactSearchChatsResult = Pick<
	IOmnichannelRoom,
	| 'fname'
	| 'ts'
	| 'v'
	| 'msgs'
	| 'servedBy'
	| 'closedAt'
	| 'closedBy'
	| 'closer'
	| 'tags'
	| '_id'
	| 'closingMessage'
	| 'source'
	| 'lastMessage'
	| 'verified'
>;

export type VisitorSearchChatsResult = Pick<
	IOmnichannelRoom,
	'fname' | 'ts' | 'msgs' | 'servedBy' | 'closedAt' | 'closedBy' | 'closer' | 'tags' | '_id' | 'closingMessage'
> & { v: Omit<IOmnichannelRoom['v'], 'lastMessageTs'> };

const LivechatRoomsSchema = {
	type: 'object',
	properties: {
		guest: {
			type: 'string',
		},
		fname: {
			type: 'string',
		},
		servedBy: {
			type: 'array',
			items: {
				type: 'string',
			},
		},
		status: {
			type: 'string',
		},
		department: {
			type: 'string',
		},
		from: {
			type: 'string',
		},
		to: {
			type: 'string',
		},
		customFields: {
			type: 'object',
			nullable: true,
		},
		current: {
			type: 'number',
		},
		itemsPerPage: {
			type: 'number',
		},
		tags: {
			type: 'array',
			items: {
				type: 'string',
			},
		},
	},
	required: ['guest', 'fname', 'servedBy', 'status', 'department', 'from', 'to', 'current', 'itemsPerPage'],
	additionalProperties: false,
};

export const isLivechatRoomsProps = ajv.compile<LivechatRoomsProps>(LivechatRoomsSchema);

type LivechatRidMessagesProps = PaginatedRequest<{ searchTerm?: string }>;

const LivechatRidMessagesSchema = {
	type: 'object',
	properties: {
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description:
				'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		searchTerm: {
			type: 'string',
			nullable: true,
			description: 'Enter a term that you want to search in the messages.',
		},
	},
	required: [],
	additionalProperties: false,
};

export const isLivechatRidMessagesProps = ajvQuery.compile<LivechatRidMessagesProps>(LivechatRidMessagesSchema);

type LivechatUsersAgentProps = PaginatedRequest<{ text?: string }>;

const LivechatUsersAgentSchema = {
	type: 'object',
	properties: {
		text: {
			type: 'string',
			nullable: true,
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
		},
	},
	required: [],
	additionalProperties: false,
};

export const isLivechatUsersAgentProps = ajvQuery.compile<LivechatUsersAgentProps>(LivechatUsersAgentSchema);

type LivechatPrioritiesProps = PaginatedRequest<{ text?: string }>;

const LivechatPrioritiesPropsSchema = {
	type: 'object',
	properties: {
		text: {
			type: 'string',
			nullable: true,
			description: 'The text with which you want to filter the result.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description:
				'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
	},
	required: [],
	additionalProperties: false,
};

export const isLivechatPrioritiesProps = ajvQuery.compile<LivechatPrioritiesProps>(LivechatPrioritiesPropsSchema);

type CreateOrUpdateLivechatSlaProps = {
	name: string;
	description?: string;
	dueTimeInMinutes: number;
};

const CreateOrUpdateLivechatSlaPropsSchema = {
	type: 'object',
	properties: {
		name: {
			type: 'string',
		},
		description: {
			type: 'string',
			nullable: true,
		},
		dueTimeInMinutes: {
			type: 'number',
		},
	},
	required: ['name', 'dueTimeInMinutes'],
	additionalProperties: false,
};

export const isCreateOrUpdateLivechatSlaProps = ajv.compile<CreateOrUpdateLivechatSlaProps>(CreateOrUpdateLivechatSlaPropsSchema);

type POSTOmnichannelContactProps = {
	_id?: string;
	token: string;
	name: string;
	username?: string;
	email?: string;
	phone?: string;
	customFields?: Record<string, unknown>;
	contactManager?: {
		username: string;
	};
};

const POSTOmnichannelContactSchema = {
	type: 'object',
	properties: {
		_id: {
			type: 'string',
			nullable: true,
		},
		token: {
			type: 'string',
		},
		name: {
			type: 'string',
		},
		username: {
			type: 'string',
			nullable: true,
		},
		email: {
			type: 'string',
			nullable: true,
		},
		phone: {
			type: 'string',
			nullable: true,
		},
		customFields: {
			type: 'object',
			nullable: true,
		},
		contactManager: {
			type: 'object',
			nullable: true,
			properties: {
				username: {
					type: 'string',
				},
			},
			required: ['username'],
			additionalProperties: false,
		},
	},
	required: ['token', 'name'],
	additionalProperties: false,
};

export const isPOSTOmnichannelContactProps = ajv.compile<POSTOmnichannelContactProps>(POSTOmnichannelContactSchema);

type POSTOmnichannelContactsProps = {
	name: string;
	emails: string[];
	phones: string[];
	customFields?: Record<string, unknown>;
	contactManager?: string;
};

const POSTOmnichannelContactsSchema = {
	type: 'object',
	properties: {
		name: {
			type: 'string',
		},
		emails: {
			type: 'array',
			items: {
				type: 'string',
			},
			uniqueItems: true,
		},
		phones: {
			type: 'array',
			items: {
				type: 'string',
			},
			uniqueItems: true,
		},
		customFields: {
			type: 'object',
			nullable: true,
		},
		contactManager: {
			type: 'string',
			nullable: true,
		},
	},
	required: ['name', 'emails', 'phones'],
	additionalProperties: false,
};

export const isPOSTOmnichannelContactsProps = ajv.compile<POSTOmnichannelContactsProps>(POSTOmnichannelContactsSchema);

type POSTUpdateOmnichannelContactsProps = {
	contactId: string;
	name?: string;
	emails?: string[];
	phones?: string[];
	customFields?: Record<string, unknown>;
	contactManager?: string;
	wipeConflicts?: boolean;
};

const POSTUpdateOmnichannelContactsSchema = {
	type: 'object',
	properties: {
		contactId: {
			type: 'string',
		},
		name: {
			type: 'string',
		},
		emails: {
			type: 'array',
			items: {
				type: 'string',
			},
			uniqueItems: true,
			nullable: true,
		},
		phones: {
			type: 'array',
			items: {
				type: 'string',
			},
			uniqueItems: true,
			nullable: true,
		},
		customFields: {
			type: 'object',
			nullable: true,
		},
		contactManager: {
			type: 'string',
			nullable: true,
		},
		wipeConflicts: {
			type: 'boolean',
			nullable: true,
		},
	},
	required: ['contactId'],
	additionalProperties: false,
};

export const isPOSTUpdateOmnichannelContactsProps = ajv.compile<POSTUpdateOmnichannelContactsProps>(POSTUpdateOmnichannelContactsSchema);

type POSTOmnichannelContactDeleteProps = {
	contactId: string;
};

const POSTOmnichannelContactDeleteSchema = {
	type: 'object',
	properties: {
		contactId: {
			type: 'string',
		},
	},
	required: ['contactId'],
	additionalProperties: false,
};

export const isPOSTOmnichannelContactDeleteProps = ajv.compile<POSTOmnichannelContactDeleteProps>(POSTOmnichannelContactDeleteSchema);

const POSTOmnichannelContactDeleteSuccess = {
	type: 'object',
	properties: {
		success: {
			type: 'boolean',
			enum: [true],
		},
	},
	additionalProperties: false,
};

export const POSTOmnichannelContactDeleteSuccessSchema = ajv.compile<void>(POSTOmnichannelContactDeleteSuccess);

type POSTOmnichannelContactsConflictsProps = {
	contactId: string;
	name?: string;
	contactManager?: string;
	customFields?: Record<string, unknown>;
	wipeConflicts?: boolean;
};

const POSTOmnichannelContactsConflictsSchema = {
	type: 'object',
	properties: {
		contactId: {
			type: 'string',
		},
		name: {
			type: 'string',
			nullable: true,
		},
		contactManager: {
			type: 'string',
			nullable: true,
		},
		customFields: {
			type: 'object',
		},
		wipeConflicts: {
			type: 'boolean',
			nullable: true,
		},
	},
	required: ['contactId'],
	additionalProperties: false,
};

export const isPOSTOmnichannelContactsConflictsProps = ajv.compile<POSTOmnichannelContactsConflictsProps>(
	POSTOmnichannelContactsConflictsSchema,
);

type GETOmnichannelContactsProps = { contactId?: string };

export const ContactVisitorAssociationSchema = {
	type: 'object',
	properties: {
		visitorId: {
			type: 'string',
		},
		source: {
			type: 'object',
			properties: {
				type: {
					type: 'string',
				},
				id: {
					type: 'string',
				},
			},
			required: ['type'],
		},
	},
	nullable: false,
	required: ['visitorId', 'source'],
};

const GETOmnichannelContactsSchema = {
	type: 'object',
	properties: {
		contactId: {
			type: 'string',
			nullable: false,
			isNotEmpty: true,
			description: "The contact's unique ID.",
		},
	},
	required: ['contactId'],
	additionalProperties: false,
};

export const isGETOmnichannelContactsProps = ajvQuery.compile<GETOmnichannelContactsProps>(GETOmnichannelContactsSchema);

type GETOmnichannelContactsSearchProps = PaginatedRequest<{
	searchText: string;
	unknown?: boolean;
}>;

const GETOmnichannelContactsSearchSchema = {
	type: 'object',
	properties: {
		...paginationQueryProperties,
		sort: {
			type: 'string',
			description:
				'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		searchText: {
			type: 'string',
			description: 'Text to search for in contact details.',
		},
		unknown: {
			type: 'boolean',
			description: "Filter by contact's unknown status.",
		},
	},
	required: [],
	additionalProperties: false,
};

export const isGETOmnichannelContactsSearchProps = ajvQuery.compile<GETOmnichannelContactsSearchProps>(GETOmnichannelContactsSearchSchema);

type GETOmnichannelContactsCheckExistenceProps = {
	contactId?: string;
	email?: string;
	phone?: string;
};

const GETOmnichannelContactsCheckExistenceSchema = {
	oneOf: [
		{
			type: 'object',
			properties: {
				contactId: {
					type: 'string',
					nullable: false,
					isNotEmpty: true,
					description: "The contact's unique ID.",
				},
			},
			required: ['contactId'],
			additionalProperties: false,
		},
		{
			type: 'object',
			properties: {
				email: {
					type: 'string',
					format: 'basic_email',
					nullable: false,
					isNotEmpty: true,
					description: "The omnichannel contact's email address.",
				},
			},
			required: ['email'],
			additionalProperties: false,
		},
		{
			type: 'object',
			properties: {
				phone: {
					type: 'string',
					nullable: false,
					isNotEmpty: true,
					description: 'Phone number of the omnichannel contact.',
				},
			},
			required: ['phone'],
			additionalProperties: false,
		},
	],
};

export const isGETOmnichannelContactsCheckExistenceProps = ajvQuery.compile<GETOmnichannelContactsCheckExistenceProps>(
	GETOmnichannelContactsCheckExistenceSchema,
);

type GETOmnichannelContactHistoryProps = PaginatedRequest<{
	contactId: string;
	source?: string;
}>;

const GETOmnichannelContactHistorySchema = {
	type: 'object',
	properties: {
		contactId: {
			type: 'string',
			description: "The contact's ID.",
		},
		source: {
			type: 'string',
			description: "The source of the contact's interaction with your organization.",
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			description:
				'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
	},
	required: ['contactId'],
	additionalProperties: false,
};

export const isGETOmnichannelContactHistoryProps = ajvQuery.compile<GETOmnichannelContactHistoryProps>(GETOmnichannelContactHistorySchema);

type GETOmnichannelContactsChannelsProps = {
	contactId: string;
};

const GETOmnichannelContactsChannelsSchema = {
	type: 'object',
	properties: {
		contactId: {
			type: 'string',
			description: "The contact's ID.",
		},
	},
	required: ['contactId'],
	additionalProperties: false,
};

export const isGETOmnichannelContactsChannelsProps = ajvQuery.compile<GETOmnichannelContactsChannelsProps>(
	GETOmnichannelContactsChannelsSchema,
);

type GETOmnichannelContactProps = { contactId: string };

const GETOmnichannelContactSchema = {
	type: 'object',
	properties: {
		contactId: {
			type: 'string',
			description: 'The contact ID.',
		},
	},
	required: ['contactId'],
	additionalProperties: false,
};

export const isGETOmnichannelContactProps = ajvQuery.compile<GETOmnichannelContactProps>(GETOmnichannelContactSchema);

type GETOmnichannelContactSearchProps = { email?: string; phone?: string; custom?: string };

type LivechatAnalyticsAgentsAverageServiceTimeProps = PaginatedRequest<{
	start: string;
	end: string;
}>;

const LivechatAnalyticsAgentsAverageServiceTimeSchema = {
	type: 'object',
	properties: {
		start: {
			type: 'string',
			description: 'The start date.',
		},
		end: {
			type: 'string',
			description: 'The end date.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			description: 'Accepted for compatibility; not used by this endpoint.',
		},
	},
	required: ['start', 'end'],
	additionalProperties: false,
};

export const isLivechatAnalyticsAgentsAverageServiceTimeProps = ajvQuery.compile<LivechatAnalyticsAgentsAverageServiceTimeProps>(
	LivechatAnalyticsAgentsAverageServiceTimeSchema,
);

const GETOmnichannelContactSearchSchema = {
	type: 'object',
	properties: {
		email: {
			type: 'string',
			description: "The contact's email address.",
		},
		phone: {
			type: 'string',
			description: "The contact's phone number.",
		},
		custom: {
			type: 'string',
			description: 'The defined custom fields.',
		},
	},
	additionalProperties: false,
};

export const isGETOmnichannelContactSearchProps = ajvQuery.compile<GETOmnichannelContactSearchProps>(GETOmnichannelContactSearchSchema);

type POSTLivechatAgentStatusProps = { status?: ILivechatAgent['statusLivechat']; agentId?: string };

const POSTLivechatAgentStatusPropsSchema = {
	type: 'object',
	properties: {
		status: {
			type: 'string',
			enum: Object.values(ILivechatAgentStatus),
			nullable: true,
		},
		agentId: {
			type: 'string',
			nullable: true,
		},
	},
	additionalProperties: false,
};

export const isPOSTLivechatAgentStatusProps = ajv.compile<POSTLivechatAgentStatusProps>(POSTLivechatAgentStatusPropsSchema);

type POSTLivechatAgentSaveInfoParams = {
	agentId: string;
	agentData: Record<string, unknown>;
	agentDepartments: string[];
};

const POSTLivechatAgentSaveInfoParamsSchema = {
	type: 'object',
	properties: {
		agentId: {
			type: 'string',
		},
		agentData: {
			type: 'object',
			additionalProperties: true,
		},
		agentDepartments: {
			type: 'array',
			items: {
				type: 'string',
			},
		},
	},
	required: ['agentId', 'agentData', 'agentDepartments'],
	additionalProperties: false,
};

export const isPOSTLivechatAgentSaveInfoParams = ajv.compile<POSTLivechatAgentSaveInfoParams>(POSTLivechatAgentSaveInfoParamsSchema);

const POSTLivechatAgentSaveInfoSuccessResponseSchema = {
	type: 'object',
	properties: {
		success: {
			type: 'boolean',
			enum: [true],
		},
	},
	additionalProperties: false,
};

export const POSTLivechatAgentSaveInfoSuccessResponse = ajv.compile<void>(POSTLivechatAgentSaveInfoSuccessResponseSchema);

type LivechatAnalyticsAgentsTotalServiceTimeProps = PaginatedRequest<{
	start: string;
	end: string;
}>;

const LivechatAnalyticsAgentsTotalServiceTimeSchema = {
	type: 'object',
	properties: {
		start: {
			type: 'string',
			description: 'The start date.',
		},
		end: {
			type: 'string',
			description: 'The end date.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			description: 'Accepted for compatibility; not used by this endpoint.',
		},
	},
	required: ['start', 'end'],
	additionalProperties: false,
};

export const isLivechatAnalyticsAgentsTotalServiceTimeProps = ajvQuery.compile<LivechatAnalyticsAgentsTotalServiceTimeProps>(
	LivechatAnalyticsAgentsTotalServiceTimeSchema,
);

type LivechatAnalyticsAgentsAvailableForServiceHistoryProps = PaginatedRequest<{
	start: string;
	end: string;
	fullReport?: string;
}>;

const LivechatAnalyticsAgentsAvailableForServiceHistorySchema = {
	type: 'object',
	properties: {
		start: {
			type: 'string',
			description: 'The start date.',
		},
		end: {
			type: 'string',
			description: 'The end date.',
		},
		fullReport: {
			type: 'string',
			nullable: true,
			description:
				'If set to true, it shares the service history which will contain more granular data such as the time of the day the agent was available.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			description: 'Accepted for compatibility; not used by this endpoint.',
		},
	},
	required: ['start', 'end'],
	additionalProperties: false,
};

export const isLivechatAnalyticsAgentsAvailableForServiceHistoryProps =
	ajvQuery.compile<LivechatAnalyticsAgentsAvailableForServiceHistoryProps>(LivechatAnalyticsAgentsAvailableForServiceHistorySchema);

type LivechatAnalyticsDepartmentsAmountOfChatsProps = PaginatedRequest<{
	start: string;
	end: string;
	answered?: string;
	departmentId?: string;
}>;

const LivechatAnalyticsDepartmentsAmountOfChatsSchema = {
	type: 'object',
	properties: {
		start: {
			type: 'string',
			description: 'The start date.',
		},
		end: {
			type: 'string',
			description: 'The end date.',
		},
		answered: {
			type: 'string',
			nullable: true,
			description: 'Whether the chats are answered or not.',
		},
		departmentId: {
			type: 'string',
			nullable: true,
			description: 'Enter the department ID for which you want the number of chats.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			description: 'Accepted for compatibility; not used by this endpoint.',
		},
	},
	required: ['start', 'end'],
	additionalProperties: false,
};

export const isLivechatAnalyticsDepartmentsAmountOfChatsProps = ajvQuery.compile<LivechatAnalyticsDepartmentsAmountOfChatsProps>(
	LivechatAnalyticsDepartmentsAmountOfChatsSchema,
);

type LivechatAnalyticsDepartmentsAverageServiceTimeProps = PaginatedRequest<{
	start: string;
	end: string;
	departmentId?: string;
}>;

const LivechatAnalyticsDepartmentsAverageServiceTimeSchema = {
	type: 'object',
	properties: {
		start: {
			type: 'string',
			description: 'The start date.',
		},
		end: {
			type: 'string',
			description: 'The end date.',
		},
		departmentId: {
			type: 'string',
			nullable: true,
			description: 'Enter the department ID for which you want the average service time.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			description: 'Accepted for compatibility; not used by this endpoint.',
		},
	},
	required: ['start', 'end'],
	additionalProperties: false,
};

export const isLivechatAnalyticsDepartmentsAverageServiceTimeProps = ajvQuery.compile<LivechatAnalyticsDepartmentsAverageServiceTimeProps>(
	LivechatAnalyticsDepartmentsAverageServiceTimeSchema,
);

type LivechatAnalyticsDepartmentsAverageChatDurationTimeProps = PaginatedRequest<{
	start: string;
	end: string;
	departmentId?: string;
}>;

const LivechatAnalyticsDepartmentsAverageChatDurationTimeSchema = {
	type: 'object',
	properties: {
		start: {
			type: 'string',
			description: 'The start date.',
		},
		end: {
			type: 'string',
			description: 'The end date.',
		},
		departmentId: {
			type: 'string',
			nullable: true,
			description: 'Enter the department ID for which you want the average chat duration.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			description: 'Accepted for compatibility; not used by this endpoint.',
		},
	},
	required: ['start', 'end'],
	additionalProperties: false,
};

export const isLivechatAnalyticsDepartmentsAverageChatDurationTimeProps =
	ajvQuery.compile<LivechatAnalyticsDepartmentsAverageChatDurationTimeProps>(LivechatAnalyticsDepartmentsAverageChatDurationTimeSchema);

type LivechatAnalyticsDepartmentsTotalServiceTimeProps = PaginatedRequest<{
	start: string;
	end: string;
	departmentId?: string;
}>;

const LivechatAnalyticsDepartmentsTotalServiceTimeSchema = {
	type: 'object',
	properties: {
		start: {
			type: 'string',
			description: 'The start date.',
		},
		end: {
			type: 'string',
			description: 'The end date.',
		},
		departmentId: {
			type: 'string',
			nullable: true,
			description: 'Enter the department ID for which you want the total service time.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			description: 'Accepted for compatibility; not used by this endpoint.',
		},
	},
	required: ['start', 'end'],
	additionalProperties: false,
};

export const isLivechatAnalyticsDepartmentsTotalServiceTimeProps = ajvQuery.compile<LivechatAnalyticsDepartmentsTotalServiceTimeProps>(
	LivechatAnalyticsDepartmentsTotalServiceTimeSchema,
);

type LivechatAnalyticsDepartmentsAverageWaitingTimeProps = PaginatedRequest<{
	start: string;
	end: string;
	departmentId?: string;
}>;

const LivechatAnalyticsDepartmentsAverageWaitingTimeSchema = {
	type: 'object',
	properties: {
		start: {
			type: 'string',
			description: 'The start date.',
		},
		end: {
			type: 'string',
			description: 'The end date.',
		},
		departmentId: {
			type: 'string',
			nullable: true,
			description: 'Enter the department ID for which you want the average waiting time.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			description: 'Accepted for compatibility; not used by this endpoint.',
		},
	},
	required: ['start', 'end'],
	additionalProperties: false,
};

export const isLivechatAnalyticsDepartmentsAverageWaitingTimeProps = ajvQuery.compile<LivechatAnalyticsDepartmentsAverageWaitingTimeProps>(
	LivechatAnalyticsDepartmentsAverageWaitingTimeSchema,
);

type LivechatAnalyticsDepartmentsTotalTransferredChatsProps = PaginatedRequest<{
	start: string;
	end: string;
	departmentId?: string;
}>;

const LivechatAnalyticsDepartmentsTotalTransferredChatsSchema = {
	type: 'object',
	properties: {
		start: {
			type: 'string',
			description: 'The start date.',
		},
		end: {
			type: 'string',
			description: 'The end date.',
		},
		departmentId: {
			type: 'string',
			nullable: true,
			description: 'Enter the department ID for which you want the total transferred chats.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			description: 'Accepted for compatibility; not used by this endpoint.',
		},
	},
	required: ['start', 'end'],
	additionalProperties: false,
};

export const isLivechatAnalyticsDepartmentsTotalTransferredChatsProps =
	ajvQuery.compile<LivechatAnalyticsDepartmentsTotalTransferredChatsProps>(LivechatAnalyticsDepartmentsTotalTransferredChatsSchema);

type LivechatAnalyticsDepartmentsTotalAbandonedChatsProps = PaginatedRequest<{
	start: string;
	end: string;
	departmentId?: string;
}>;

const LivechatAnalyticsDepartmentsTotalAbandonedChatsSchema = {
	type: 'object',
	properties: {
		start: {
			type: 'string',
			description: 'The start date.',
		},
		end: {
			type: 'string',
			description: 'The end date.',
		},
		departmentId: {
			type: 'string',
			nullable: true,
			description: 'Enter the department ID for which you want the total abandoned chats.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			description: 'Accepted for compatibility; not used by this endpoint.',
		},
	},
	required: ['start', 'end'],
	additionalProperties: false,
};

export const isLivechatAnalyticsDepartmentsTotalAbandonedChatsProps =
	ajvQuery.compile<LivechatAnalyticsDepartmentsTotalAbandonedChatsProps>(LivechatAnalyticsDepartmentsTotalAbandonedChatsSchema);

type LivechatAnalyticsDepartmentsPercentageAbandonedChatsProps = PaginatedRequest<{
	start: string;
	end: string;
	departmentId?: string;
}>;

const LivechatAnalyticsDepartmentsPercentageAbandonedChatsSchema = {
	type: 'object',
	properties: {
		start: {
			type: 'string',
			description: 'The start date.',
		},
		end: {
			type: 'string',
			description: 'The end date.',
		},
		departmentId: {
			type: 'string',
			nullable: true,
			description: 'Enter the department ID for which you want the percentage of abandoned chats.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			description: 'Accepted for compatibility; not used by this endpoint.',
		},
	},
	required: ['start', 'end'],
	additionalProperties: false,
};

export const isLivechatAnalyticsDepartmentsPercentageAbandonedChatsProps =
	ajvQuery.compile<LivechatAnalyticsDepartmentsPercentageAbandonedChatsProps>(LivechatAnalyticsDepartmentsPercentageAbandonedChatsSchema);

type GETAgentNextToken = {
	department?: string;
};

const GETAgentNextTokenSchema = {
	type: 'object',
	properties: {
		department: {
			type: 'string',
			nullable: true,
			description: 'ID of the department to pick the next agent from; defaults to the required department when the workspace enforces one.',
		},
	},
	additionalProperties: false,
};

export const isGETAgentNextToken = ajvQuery.compile<GETAgentNextToken>(GETAgentNextTokenSchema);

type GETLivechatConfigParams = {
	token?: string;
	department?: string;
	businessUnit?: string;
};

const GETLivechatConfigParamsSchema = {
	type: 'object',
	properties: {
		token: {
			type: 'string',
			nullable: true,
			description: 'The visitor token.',
		},
		department: {
			type: 'string',
			nullable: true,
			description: "The visitor's department.",
		},
		businessUnit: {
			type: 'string',
			nullable: true,
			description: 'ID of the business unit whose Livechat settings are returned.',
		},
	},
	additionalProperties: false,
};

export const isGETLivechatConfigParams = ajvQuery.compile<GETLivechatConfigParams>(GETLivechatConfigParamsSchema);

export const GETLivechatConfigRoutingSchema = {
	type: 'object',
	properties: {
		config: {
			type: 'object',
			nullable: true,
			properties: {
				previewRoom: {
					type: 'boolean',
				},
				showConnecting: {
					type: 'boolean',
				},
				showQueue: {
					type: 'boolean',
				},
				showQueueLink: {
					type: 'boolean',
				},
				returnQueue: {
					type: 'boolean',
				},
				enableTriggerAction: {
					type: 'boolean',
				},
				autoAssignAgent: {
					type: 'boolean',
				},
			},
		},
		success: {
			type: 'boolean',
			enum: [true],
		},
	},
	additionalProperties: false,
};

export const GETLivechatConfigRouting = ajvQuery.compile<{ config: OmichannelRoutingConfig | undefined }>(GETLivechatConfigRoutingSchema);

type POSTLivechatCustomFieldParams = {
	token: string;
	key: string;
	value: string;
	overwrite: boolean;
};

const POSTLivechatCustomFieldParamsSchema = {
	type: 'object',
	properties: {
		token: {
			type: 'string',
		},
		key: {
			type: 'string',
		},
		value: {
			type: 'string',
		},
		overwrite: {
			type: 'boolean',
		},
	},
	required: ['token', 'key', 'value', 'overwrite'],
	additionalProperties: false,
};

export const isPOSTLivechatCustomFieldParams = ajv.compile<POSTLivechatCustomFieldParams>(POSTLivechatCustomFieldParamsSchema);

type POSTLivechatCustomFieldsParams = {
	token: string;
	customFields: {
		key: string;
		value: string;
		overwrite: boolean;
	}[];
};

const POSTLivechatCustomFieldsParamsSchema = {
	type: 'object',
	properties: {
		token: {
			type: 'string',
		},
		customFields: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					key: {
						type: 'string',
					},
					value: {
						type: 'string',
					},
					overwrite: {
						type: 'boolean',
					},
				},
				required: ['key', 'value', 'overwrite'],
				additionalProperties: false,
			},
		},
	},
	required: ['token', 'customFields'],
	additionalProperties: false,
};

export const isPOSTLivechatCustomFieldsParams = ajv.compile<POSTLivechatCustomFieldsParams>(POSTLivechatCustomFieldsParamsSchema);

type GETWebRTCCall = { rid: string };

const GETWebRTCCallSchema = {
	type: 'object',
	properties: {
		rid: {
			type: 'string',
		},
	},
	required: ['rid'],
	additionalProperties: false,
};

export const isGETWebRTCCall = ajvQuery.compile<GETWebRTCCall>(GETWebRTCCallSchema);

type PUTWebRTCCallId = { rid: string; status: string };

const PUTWebRTCCallIdSchema = {
	type: 'object',
	properties: {
		rid: {
			type: 'string',
		},
		status: {
			type: 'string',
		},
	},
	required: ['rid', 'status'],
	additionalProperties: false,
};

export const isPUTWebRTCCallId = ajv.compile<PUTWebRTCCallId>(PUTWebRTCCallIdSchema);

type POSTLivechatTranscriptParams = {
	rid: string;
	token: string;
	email: string;
	subject?: string;
};

const POSTLivechatTranscriptParamsSchema = {
	type: 'object',
	properties: {
		rid: {
			type: 'string',
		},
		token: {
			type: 'string',
		},
		email: {
			type: 'string',
		},
		subject: {
			type: 'string',
		},
	},
	required: ['rid', 'token', 'email'],
	additionalProperties: false,
};

export const isPOSTLivechatTranscriptParams = ajv.compile<POSTLivechatTranscriptParams>(POSTLivechatTranscriptParamsSchema);

type POSTLivechatOfflineMessageParams = {
	name: string;
	email: string;
	message: string;
	department?: string;
	host?: string;
};

const POSTLivechatOfflineMessageParamsSchema = {
	type: 'object',
	properties: {
		name: {
			type: 'string',
		},
		email: {
			type: 'string',
		},
		message: {
			type: 'string',
		},
		department: {
			type: 'string',
			nullable: true,
		},
		host: {
			type: 'string',
			nullable: true,
		},
	},
	required: ['name', 'email', 'message'],
	additionalProperties: false,
};

export const isPOSTLivechatOfflineMessageParams = ajv.compile<POSTLivechatOfflineMessageParams>(POSTLivechatOfflineMessageParamsSchema);

type POSTLivechatPageVisitedParams = {
	token: string;
	rid?: string;
	pageInfo: {
		title: string;
		change: string;
		location: {
			href: string;
		};
	};
};

const POSTLivechatPageVisitedParamsSchema = {
	type: 'object',
	properties: {
		token: {
			type: 'string',
		},
		rid: {
			type: 'string',
			nullable: true,
		},
		pageInfo: {
			type: 'object',
			properties: {
				title: {
					type: 'string',
				},
				change: {
					type: 'string',
				},
				location: {
					type: 'object',
					properties: {
						href: {
							type: 'string',
						},
					},
					required: ['href'],
					additionalProperties: false,
				},
			},
			required: ['title', 'change', 'location'],
			additionalProperties: false,
		},
	},
	required: ['token', 'pageInfo'],
	additionalProperties: false,
};

export const isPOSTLivechatPageVisitedParams = ajv.compile<POSTLivechatPageVisitedParams>(POSTLivechatPageVisitedParamsSchema);

type POSTLivechatMessageParams = {
	token: string;
	rid: string;
	msg: string;
	_id?: string;
	agent?: {
		agentId: string;
		username: string;
	};
};

const POSTLivechatMessageParamsSchema = {
	type: 'object',
	properties: {
		token: {
			type: 'string',
		},
		rid: {
			type: 'string',
		},
		msg: {
			type: 'string',
		},
		_id: {
			type: 'string',
			nullable: true,
		},
		agent: {
			type: 'object',
			properties: {
				agentId: {
					type: 'string',
				},
				username: {
					type: 'string',
				},
			},
			required: ['agentId', 'username'],
			additionalProperties: false,
		},
	},
	required: ['token', 'rid', 'msg'],
	additionalProperties: false,
};

export const isPOSTLivechatMessageParams = ajv.compile<POSTLivechatMessageParams>(POSTLivechatMessageParamsSchema);

type GETLivechatMessageIdParams = {
	token: string;
	rid: string;
};

const GETLivechatMessageIdParamsSchema = {
	type: 'object',
	properties: {
		token: {
			type: 'string',
			description: 'The visitor token.',
		},
		rid: {
			type: 'string',
			description: 'The room ID.',
		},
	},
	required: ['token', 'rid'],
	additionalProperties: false,
};

export const isGETLivechatMessageIdParams = ajvQuery.compile<GETLivechatMessageIdParams>(GETLivechatMessageIdParamsSchema);

type PUTLivechatMessageIdParams = {
	token: string;
	rid: string;
	msg: string;
};

const PUTLivechatMessageIdParamsSchema = {
	type: 'object',
	properties: {
		token: {
			type: 'string',
		},
		rid: {
			type: 'string',
		},
		msg: {
			type: 'string',
		},
	},
	required: ['token', 'rid', 'msg'],
	additionalProperties: false,
};

export const isPUTLivechatMessageIdParams = ajv.compile<PUTLivechatMessageIdParams>(PUTLivechatMessageIdParamsSchema);

type DELETELivechatMessageIdParams = {
	token: string;
	rid: string;
};

const DELETELivechatMessageIdParamsSchema = {
	type: 'object',
	properties: {
		token: {
			type: 'string',
		},
		rid: {
			type: 'string',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
		},
	},
	required: ['token', 'rid'],
	additionalProperties: false,
};

export const isDELETELivechatMessageIdParams = ajv.compile<DELETELivechatMessageIdParams>(DELETELivechatMessageIdParamsSchema);

type GETLivechatMessagesHistoryRidParams = PaginatedRequest<{
	searchText?: string;
	token: string;
	ls?: string;
	end?: string;
	limit?: number;
}>;

const GETLivechatMessagesHistoryRidParamsSchema = {
	type: 'object',
	properties: {
		searchText: {
			type: 'string',
			nullable: true,
			description: 'Accepted for compatibility; not used by this endpoint.',
		},
		token: {
			type: 'string',
			description: 'The visitor token.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description: 'Accepted for compatibility; not used by this endpoint.',
		},
		ls: {
			type: 'string',
			nullable: true,
			description: 'The timestamp to start loading the messages.',
		},
		end: {
			type: 'string',
			nullable: true,
			description: 'Returns only messages sent before this timestamp.',
		},
		limit: {
			type: 'number',
			nullable: true,
			description: 'The number of messages to load.',
		},
	},
	required: ['token'],
	additionalProperties: false,
};

export const isGETLivechatMessagesHistoryRidParams = ajvQuery.compile<GETLivechatMessagesHistoryRidParams>(
	GETLivechatMessagesHistoryRidParamsSchema,
);

type GETLivechatMessagesParams = {
	visitor: {
		token: string;
	};
	// Must be of at least 1 item
	messages: {
		msg: string;
	}[];
};

const GETLivechatMessagesParamsSchema = {
	type: 'object',
	properties: {
		visitor: {
			type: 'object',
			properties: {
				token: {
					type: 'string',
				},
			},
			required: ['token'],
			additionalProperties: false,
		},
		messages: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					msg: {
						type: 'string',
					},
				},
				required: ['msg'],
				additionalProperties: false,
			},
			minItems: 1,
		},
	},
	required: ['visitor', 'messages'],
	additionalProperties: false,
};

export const isGETLivechatMessagesParams = ajvQuery.compile<GETLivechatMessagesParams>(GETLivechatMessagesParamsSchema);

type GETLivechatRoomParams = {
	token: string;
	rid?: string;
	agentId?: string;
	sla?: string;
	priority?: string;
};

const GETLivechatRoomParamsSchema = {
	type: 'object',
	properties: {
		token: {
			type: 'string',
			description: 'The visitor token.',
		},
		rid: {
			type: 'string',
			nullable: true,
			description: 'The room ID.',
		},
		agentId: {
			type: 'string',
			nullable: true,
			description: 'The agent ID.',
		},
		sla: {
			type: 'string',
			nullable: true,
			description: 'ID of the SLA policy to set on the room when a new room is created.',
		},
		priority: {
			type: 'string',
			nullable: true,
			description: 'ID of the priority to set on the room when a new room is created.',
		},
	},
	required: ['token'],
	additionalProperties: false,
};

export const isGETLivechatRoomParams = ajvQuery.compile<GETLivechatRoomParams>(GETLivechatRoomParamsSchema);

type POSTLivechatRoomCloseParams = {
	token: string;
	rid: string;
};

const POSTLivechatRoomCloseParamsSchema = {
	type: 'object',
	properties: {
		token: {
			type: 'string',
		},
		rid: {
			type: 'string',
		},
	},
	required: ['token', 'rid'],
	additionalProperties: false,
};

export const isPOSTLivechatRoomCloseParams = ajv.compile<POSTLivechatRoomCloseParams>(POSTLivechatRoomCloseParamsSchema);

type POSTLivechatRoomCloseByUserParams = {
	rid: string;
	comment?: string;
	tags?: string[];
	generateTranscriptPdf?: boolean;
	forceClose?: boolean;
	transcriptEmail?:
		| {
				// Note: if sendToVisitor is false, then any previously requested transcripts (like via livechat:requestTranscript) will be also cancelled
				sendToVisitor: false;
		  }
		| {
				sendToVisitor: true;
				requestData: Pick<NonNullable<IOmnichannelRoom['transcriptRequest']>, 'email' | 'subject'>;
		  };
};

const POSTLivechatRoomCloseByUserParamsSchema = {
	type: 'object',
	properties: {
		rid: {
			type: 'string',
		},
		comment: {
			type: 'string',
			nullable: true,
		},
		tags: {
			type: 'array',
			items: {
				type: 'string',
			},
			nullable: true,
		},
		generateTranscriptPdf: {
			type: 'boolean',
			nullable: true,
		},
		transcriptEmail: {
			type: 'object',
			properties: {
				sendToVisitor: {
					type: 'boolean',
				},
				requestData: {
					type: 'object',
					properties: {
						email: {
							type: 'string',
						},
						subject: {
							type: 'string',
						},
					},
					required: ['email', 'subject'],
					additionalProperties: false,
				},
			},
			required: ['sendToVisitor'],
			additionalProperties: false,
		},
		forceClose: {
			type: 'boolean',
		},
	},
	required: ['rid'],
	additionalProperties: false,
};

export const isPOSTLivechatRoomCloseByUserParams = ajv.compile<POSTLivechatRoomCloseByUserParams>(POSTLivechatRoomCloseByUserParamsSchema);

type POSTLivechatVisitorDepartmentTransferParams = {
	token: string;
	rid: string;
	department: string;
};

const POSTLivechatVisitorDepartmentTransferParamsSchema = {
	type: 'object',
	properties: {
		token: {
			type: 'string',
		},
		rid: {
			type: 'string',
		},
		department: {
			type: 'string',
		},
	},
	required: ['token', 'rid', 'department'],
	additionalProperties: false,
};

export const isPOSTLivechatVisitorDepartmentTransferParams = ajv.compile<POSTLivechatVisitorDepartmentTransferParams>(
	POSTLivechatVisitorDepartmentTransferParamsSchema,
);

type POSTLivechatRoomSurveyParams = {
	token: string;
	rid: string;
	data: {
		name: string;
		value: string;
	}[];
};

const POSTLivechatRoomSurveyParamsSchema = {
	type: 'object',
	properties: {
		token: {
			type: 'string',
		},
		rid: {
			type: 'string',
		},
		data: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					name: {
						type: 'string',
					},
					value: {
						type: 'string',
					},
				},
				required: ['name', 'value'],
				additionalProperties: false,
			},
			minItems: 1,
		},
	},
	required: ['token', 'rid', 'data'],
	additionalProperties: false,
};

export const isPOSTLivechatRoomSurveyParams = ajv.compile<POSTLivechatRoomSurveyParams>(POSTLivechatRoomSurveyParamsSchema);

type POSTCannedResponsesProps = {
	_id?: string;
	shortcut: string;
	text: string;
	scope: string;
	departmentId?: string;
	tags?: string[];
};

const POSTCannedResponsesPropsSchema = {
	type: 'object',
	properties: {
		_id: {
			type: 'string',
			nullable: true,
		},
		shortcut: {
			type: 'string',
		},
		text: {
			type: 'string',
		},
		scope: {
			type: 'string',
		},
		departmentId: {
			type: 'string',
			nullable: true,
		},
		tags: {
			type: 'array',
			items: {
				type: 'string',
			},
			nullable: true,
		},
	},
	required: ['shortcut', 'text', 'scope'],
	additionalProperties: false,
};

export const isPOSTCannedResponsesProps = ajv.compile<POSTCannedResponsesProps>(POSTCannedResponsesPropsSchema);

type POSTLivechatUsersTypeProps = {
	username: string;
};

const POSTLivechatUsersTypePropsSchema = {
	type: 'object',
	properties: {
		username: {
			type: 'string',
		},
	},
	required: ['username'],
	additionalProperties: false,
};

export const isPOSTLivechatUsersTypeProps = ajv.compile<POSTLivechatUsersTypeProps>(POSTLivechatUsersTypePropsSchema);

type GETLivechatVisitorsPagesVisitedRoomIdParams = PaginatedRequest;

const GETLivechatVisitorsPagesVisitedRoomIdParamsSchema = {
	type: 'object',
	properties: {
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description: 'JSON object of fields to order by, with 1 for ascending and -1 for descending, for example `{"ts": -1}`.',
		},
	},
	additionalProperties: false,
};

export const isGETLivechatVisitorsPagesVisitedRoomIdParams = ajvQuery.compile<GETLivechatVisitorsPagesVisitedRoomIdParams>(
	GETLivechatVisitorsPagesVisitedRoomIdParamsSchema,
);

type GETLivechatVisitorsChatHistoryRoomRoomIdVisitorVisitorIdParams = PaginatedRequest;

const GETLivechatVisitorsChatHistoryRoomRoomIdVisitorVisitorIdParamsSchema = {
	type: 'object',
	properties: {
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description:
				'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
	},
	additionalProperties: false,
};

export const isGETLivechatVisitorsChatHistoryRoomRoomIdVisitorVisitorIdParams =
	ajvQuery.compile<GETLivechatVisitorsChatHistoryRoomRoomIdVisitorVisitorIdParams>(
		GETLivechatVisitorsChatHistoryRoomRoomIdVisitorVisitorIdParamsSchema,
	);

type GETLivechatVisitorsSearchChatsRoomRoomIdVisitorVisitorIdParams = PaginatedRequest<{
	searchText?: string;
	closedChatsOnly?: string;
	servedChatsOnly?: string;
	source?: string;
}>;

const GETLivechatVisitorsSearchChatsRoomRoomIdVisitorVisitorIdParamsSchema = {
	type: 'object',
	properties: {
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description:
				'Sort the events in the ascending (`1`) or descending (`-1`) order. By default, the result is sorted in descending order. The most recent chats are returned first. Enter the value as: `sort[ts]=1` or `sort[ts]=-1`. Here `ts` refers to timestamp.',
		},
		searchText: {
			type: 'string',
			nullable: true,
			description: 'Enter the text to search for within the chat.',
		},
		closedChatsOnly: {
			type: 'string',
			nullable: true,
			description: 'Filter the results to display only closed chats. The value can be `"true"` or `"false"`.',
		},
		servedChatsOnly: {
			type: 'string',
			nullable: true,
			description: 'Filter the results to display only chats that are joined by agents. The value can be `"true"` or `"false"`.',
		},
		source: {
			type: 'string',
			nullable: true,
			description: 'Filter the results by the source of the chat. The value can be: `widget`, `sms`, `api`, `email`, `app`, `other`.',
		},
	},
	additionalProperties: false,
};

export const isGETLivechatVisitorsSearchChatsRoomRoomIdVisitorVisitorIdParams =
	ajvQuery.compile<GETLivechatVisitorsSearchChatsRoomRoomIdVisitorVisitorIdParams>(
		GETLivechatVisitorsSearchChatsRoomRoomIdVisitorVisitorIdParamsSchema,
	);

type GETLivechatVisitorsAutocompleteParams = { selector: string };

const GETLivechatVisitorsAutocompleteParamsSchema = {
	type: 'object',
	properties: {
		selector: {
			type: 'string',
			description: 'A JSON string containing the search `term` and an optional array of visitor IDs to exclude in `exceptions`.',
		},
	},
	required: ['selector'],
	additionalProperties: false,
};

export const isGETLivechatVisitorsAutocompleteParams = ajvQuery.compile<GETLivechatVisitorsAutocompleteParams>(
	GETLivechatVisitorsAutocompleteParamsSchema,
);

type GETLivechatVisitorsSearch = PaginatedRequest<{ term?: string }>;

const GETLivechatVisitorsSearchSchema = {
	type: 'object',
	properties: {
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description: `Sort the results by ascending (\`1\`) or descending (\`-1\`) order. The following options are available:
 * \`ts\`: Sort by timestamp. For example, \`sort={"ts":1}\` or \`sort={"ts":-1}\`. By default, results are sorted in descending order of timestamp.
 * \`lastChat.ts\`: Last chat timestamp. For example, \`sort={"lastChat.ts":1}\` or \`sort={"lastChat":-1}\`.
 * \`name\`: Visitor name. For example, \`sort={"name":1}\` or \`sort={"name":-1}\`.
 * \`username\`: Visitor username. For example, \`sort={"username":1}\` or \`sort={"username":-1}\`.`,
		},
		term: {
			type: 'string',
			description: "The visitor's name, username, email, or phone.",
		},
	},
	required: ['term'],
	additionalProperties: false,
};

export const isGETLivechatVisitorsSearch = ajvQuery.compile<GETLivechatVisitorsSearch>(GETLivechatVisitorsSearchSchema);

type GETLivechatAgentsAgentIdDepartmentsParams = { enabledDepartmentsOnly?: booleanString };

const GETLivechatAgentsAgentIdDepartmentsParamsSchema = {
	type: 'object',
	properties: {
		enabledDepartmentsOnly: {
			type: 'string',
			nullable: true,
			description: 'Set to `true` to only return departments that are enabled.',
		},
	},
	additionalProperties: false,
};

export const isGETLivechatAgentsAgentIdDepartmentsParams = ajvQuery.compile<GETLivechatAgentsAgentIdDepartmentsParams>(
	GETLivechatAgentsAgentIdDepartmentsParamsSchema,
);

type GETBusinessHourParams = { _id?: string; type?: string };

const GETBusinessHourParamsSchema = {
	type: 'object',
	properties: {
		_id: {
			type: 'string',
			nullable: true,
			description: 'ID of the business hour to return; only meaningful for the `custom` type.',
		},
		type: {
			type: 'string',
			nullable: true,
			description: 'Type of business hour to return, `default` or `custom`; defaults to `default`.',
		},
	},
	additionalProperties: false,
};

export const isGETBusinessHourParams = ajvQuery.compile<GETBusinessHourParams>(GETBusinessHourParamsSchema);

type GETLivechatTriggersParams = PaginatedRequest;

const GETLivechatTriggersParamsSchema = {
	type: 'object',
	properties: {
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description:
				'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
	},
	additionalProperties: false,
};

// TODO: Remove these types after business hour endpoint refactor, see CORE-1552
type BusinessHourDaysTime = {
	day: string;
	start: { time: string };
	finish: { time: string };
	open: boolean;
};

type BusinessHourWorkHours = {
	day: string;
	start: string;
	finish: string;
	open: boolean;
};

export type POSTLivechatBusinessHoursSaveParams = {
	name: string;
	timezoneName: string;
	daysOpen: string[];
	daysTime?: BusinessHourDaysTime[];
	departmentsToApplyBusinessHour: string;
	active: boolean;
	_id?: string;
	type: string;
	timezone?: string;
	workHours: BusinessHourWorkHours[];
};

const POSTLivechatBusinessHoursSaveParamsSchema = {
	type: 'object',
	properties: {
		name: {
			type: 'string',
		},
		timezoneName: {
			type: 'string',
		},
		daysOpen: {
			type: 'array',
			items: {
				type: 'string',
			},
		},
		daysTime: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					day: { type: 'string' },
					start: {
						type: 'object',
						properties: {
							time: { type: 'string' },
						},
						required: ['time'],
						additionalProperties: false,
					},
					finish: {
						type: 'object',
						properties: {
							time: { type: 'string' },
						},
						required: ['time'],
						additionalProperties: false,
					},
					open: { type: 'boolean' },
				},
				required: ['day', 'start', 'finish', 'open'],
				additionalProperties: false,
			},
			minItems: 1,
		},
		departmentsToApplyBusinessHour: {
			type: 'string',
		},
		active: {
			type: 'boolean',
		},
		_id: {
			type: 'string',
			nullable: true,
		},
		type: {
			type: 'string',
		},
		timezone: {
			type: 'string',
		},
		workHours: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					day: { type: 'string' },
					start: { type: 'string' },
					finish: { type: 'string' },
					open: { type: 'boolean' },
				},
				required: ['day', 'start', 'finish', 'open'],
				additionalProperties: false,
			},
			minItems: 1,
		},
	},
	required: ['name', 'timezoneName', 'daysOpen', 'departmentsToApplyBusinessHour', 'active', 'type', 'workHours'],
	additionalProperties: false,
};

export const isPOSTLivechatBusinessHoursSaveParams = ajv.compile<POSTLivechatBusinessHoursSaveParams>(
	POSTLivechatBusinessHoursSaveParamsSchema,
);

export const POSTLivechatBusinessHoursSaveSuccessSchema = {
	type: 'object',
	properties: {
		success: {
			type: 'boolean',
			enum: [true],
		},
	},
	required: ['success'],
	additionalProperties: false,
};

export const POSTLivechatBusinessHoursSaveSuccessResponse = ajv.compile<void>(POSTLivechatBusinessHoursSaveSuccessSchema);

type POSTLivechatBusinessHoursRemoveParams = {
	_id: string;
	type: string;
};

const POSTLivechatBusinessHoursRemoveParamsSchema = {
	type: 'object',
	properties: {
		_id: {
			type: 'string',
		},
		type: {
			type: 'string',
		},
	},
	required: ['_id', 'type'],
	additionalProperties: false,
};

export const isPOSTLivechatBusinessHoursRemoveParams = ajv.compile<POSTLivechatBusinessHoursRemoveParams>(
	POSTLivechatBusinessHoursRemoveParamsSchema,
);

export const POSTLivechatBusinessHoursRemoveSuccessSchema = {
	type: 'object',
	properties: {
		success: {
			type: 'boolean',
			enum: [true],
		},
	},
	required: ['success'],
	additionalProperties: false,
};

export const POSTLivechatBusinessHoursRemoveSuccessResponse = ajv.compile<void>(POSTLivechatBusinessHoursRemoveSuccessSchema);

export type POSTLivechatBusinessHoursStatusParams = {
	enabled: boolean;
};

const POSTLivechatBusinessHoursStatusParamsSchema = {
	type: 'object',
	properties: {
		enabled: {
			type: 'boolean',
		},
	},
	required: ['enabled'],
	additionalProperties: false,
};

export const isPOSTLivechatBusinessHoursStatusParams = ajv.compile<POSTLivechatBusinessHoursStatusParams>(
	POSTLivechatBusinessHoursStatusParamsSchema,
);

export const isGETLivechatTriggersParams = ajvQuery.compile<GETLivechatTriggersParams>(GETLivechatTriggersParamsSchema);

export type GETLivechatRoomsParams = PaginatedRequest<{
	createdAt?: string;
	customFields?: string;
	closedAt?: string;
	agents?: string[];
	roomName?: string;
	// TODO: support only arrays on next major
	departmentId?: string | string[];
	open?: string | boolean;
	onhold?: string | boolean;
	queued?: string | boolean;
	tags?: string[];
	units?: string[];
}>;

const GETLivechatRoomsParamsSchema = {
	type: 'object',
	properties: {
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description:
				'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		createdAt: {
			type: 'string',
			nullable: true,
			description: 'An object representing when the room was created (can also be filtered only with `start` or `end`).',
		},
		customFields: {
			type: 'string',
			nullable: true,
			description: 'An object with custom fields to be filtered (previously created and populated at custom fields endpoints)',
		},
		closedAt: {
			type: 'string',
			nullable: true,
			description: 'An object representing when the room was closed (can also be filtered only with `start` or `end`).',
		},
		agents: {
			type: 'array',
			items: {
				type: 'string',
			},
			nullable: true,
			description: 'A list of agent IDs.',
		},
		roomName: {
			type: 'string',
			nullable: true,
			description: "The room's name.",
		},
		departmentId: {
			anyOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
			description: 'The department ID. You can also enter multiple IDs as an array of string values.',
		},
		open: {
			anyOf: [
				{ type: 'string', nullable: true },
				{ type: 'boolean', nullable: true },
			],
			description: 'If it should filter by open/closed rooms.',
		},
		onhold: {
			anyOf: [
				{ type: 'string', nullable: true },
				{ type: 'boolean', nullable: true },
			],
			description: 'Whether you want to include rooms that are on hold or not.',
		},
		queued: {
			anyOf: [
				{ type: 'string', nullable: true },
				{ type: 'boolean', nullable: true },
			],
			description: 'Whether you want to include queued rooms or not.',
		},
		tags: {
			type: 'array',
			items: {
				type: 'string',
			},
			nullable: true,
			description: 'A list of tags.',
		},
		units: {
			type: 'array',
			items: {
				type: 'string',
			},
			description: 'Enter the unit IDs you want to include as an array of string values.',
		},
	},
	additionalProperties: false,
};

export const isGETLivechatRoomsParams = ajvQuery.compile<GETLivechatRoomsParams>(GETLivechatRoomsParamsSchema);

export type POSTLivechatRoomPriorityParams = {
	priorityId: string;
};

const POSTLivechatRoomPriorityParamsSchema = {
	type: 'object',
	properties: {
		priorityId: {
			type: 'string',
		},
	},
	required: ['priorityId'],
	additionalProperties: false,
};

export const isPOSTLivechatRoomPriorityParams = ajv.compile<POSTLivechatRoomPriorityParams>(POSTLivechatRoomPriorityParamsSchema);

type GETLivechatQueueParams = PaginatedRequest<{ agentId?: string; departmentId?: string; includeOfflineAgents?: string }>;

const GETLivechatQueueParamsSchema = {
	type: 'object',
	properties: {
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description:
				'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		agentId: {
			type: 'string',
			nullable: true,
			description: 'The agent ID.',
		},
		departmentId: {
			type: 'string',
			nullable: true,
			description: 'The department ID.',
		},
		includeOfflineAgents: {
			type: 'string',
			nullable: true,
			description: 'Whether you want to include offline agents or not.',
		},
	},
	additionalProperties: false,
};

export const isGETLivechatQueueParams = ajvQuery.compile<GETLivechatQueueParams>(GETLivechatQueueParamsSchema);

type GETLivechatPrioritiesParams = PaginatedRequest<{ text?: string }>;

const GETLivechatPrioritiesParamsSchema = {
	type: 'object',
	properties: {
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description:
				'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		text: {
			type: 'string',
			nullable: true,
			description: 'Filter the search result with the text.',
		},
	},
	required: [],
	additionalProperties: false,
};

export const isGETLivechatPrioritiesParams = ajvQuery.compile<GETLivechatPrioritiesParams>(GETLivechatPrioritiesParamsSchema);

type DELETELivechatPriorityParams = {
	priorityId: string;
};

const DELETELivechatPriorityParamsSchema = {
	type: 'object',
	properties: {
		priorityId: {
			type: 'string',
		},
	},
	required: ['priorityId'],
	additionalProperties: false,
};

export const isDELETELivechatPriorityParams = ajv.compile<DELETELivechatPriorityParams>(DELETELivechatPriorityParamsSchema);

type POSTLivechatPriorityParams = { name: string; level: string };

const POSTLivechatPriorityParamsSchema = {
	type: 'object',
	properties: {
		name: {
			type: 'string',
			nullable: false,
		},
		level: {
			type: 'string',
			nullable: false,
		},
	},
	required: ['name', 'level'],
	additionalProperties: false,
};

export const isPOSTLivechatPriorityParams = ajv.compile<POSTLivechatPriorityParams>(POSTLivechatPriorityParamsSchema);

type GETLivechatInquiriesListParams = PaginatedRequest<{ department?: string }>;

const GETLivechatInquiriesListParamsSchema = {
	type: 'object',
	properties: {
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description: `Sort the inquiries in ascending (\`1\`) or descending (\`-1\`) order. The available options are:
 * \`ts\`: Sort by timestamp. \`sort={"ts": 1}\` or \`sort={"ts": -1}\` (newest first, default)
 * \`name\`: Sort by inquiry name. \`sort={"name": 1}\` or \`sort={"name": -1}\`
 * \`priorityWeight\`: Sort by priority of the inquiry. \`sort={"priorityWeight": 1}\` or \`sort={"priorityWeight": -1}\`
 * \`estimatedWaitingTimeQueue\`: Sort by the estimated waiting time in the queue. \`sort={"estimatedWaitingTimeQueue": 1}\` or \`sort={"estimatedWaitingTimeQueue": -1}\`
 * \`status\`: Sort by inquiry status. \`sort={"status": 1}\` or \`sort={"status": 1}\`
 * You can also use multiple options for the sort query. For example, \`sort={"estimatedWaitingTimeQueue": 1, "priorityWeight": -1}\`.`,
		},
		department: {
			type: 'string',
			nullable: true,
			description: 'The department ID or name.',
		},
	},
	additionalProperties: false,
};

export const isGETLivechatInquiriesListParams = ajvQuery.compile<GETLivechatInquiriesListParams>(GETLivechatInquiriesListParamsSchema);

type POSTLivechatInquiriesTakeParams = {
	inquiryId: string;
	userId?: string;
	options?: {
		clientAction: boolean;
		forwardingToDepartment?: {
			oldDepartmentId: string;
			transferData: unknown;
		};
	};
};

const POSTLivechatInquiriesTakeParamsSchema = {
	type: 'object',
	properties: {
		inquiryId: {
			type: 'string',
		},
		userId: {
			type: 'string',
			nullable: true,
		},
		options: {
			type: 'object',
			nullable: true,
			properties: {
				clientAction: {
					type: 'boolean',
				},
				forwardingToDepartment: {
					type: 'object',
					nullable: true,
					properties: {
						oldDepartmentId: {
							type: 'string',
						},
						transferData: {
							type: 'object',
						},
					},
					required: ['oldDepartmentId', 'transferData'],
					additionalProperties: false,
				},
			},
			required: ['clientAction'],
			additionalProperties: false,
		},
	},
	additionalProperties: false,
	required: ['inquiryId'],
};

export const isPOSTLivechatInquiriesTakeParams = ajv.compile<POSTLivechatInquiriesTakeParams>(POSTLivechatInquiriesTakeParamsSchema);

type GETLivechatInquiriesQueuedForUserParams = PaginatedRequest<{ department?: string }>;

const GETLivechatInquiriesQueuedForUserParamsSchema = {
	type: 'object',
	properties: {
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description:
				'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		department: {
			type: 'string',
			nullable: true,
			description: 'The department ID or name.',
		},
	},
	additionalProperties: false,
};

export const isGETLivechatInquiriesQueuedForUserParams = ajvQuery.compile<GETLivechatInquiriesQueuedForUserParams>(
	GETLivechatInquiriesQueuedForUserParamsSchema,
);

type GETLivechatInquiriesGetOneParams = {
	roomId: string;
};

const GETLivechatInquiriesGetOneParamsSchema = {
	type: 'object',
	properties: {
		roomId: {
			type: 'string',
			description: 'The room ID.',
		},
	},
	additionalProperties: false,
	required: ['roomId'],
};

export const isGETLivechatInquiriesGetOneParams = ajvQuery.compile<GETLivechatInquiriesGetOneParams>(
	GETLivechatInquiriesGetOneParamsSchema,
);

type POSTLivechatInquiriesReturnAsInquiry = {
	roomId: string;
	departmentId?: string;
};

const POSTLivechatInquiriesReturnAsInquirySchema = {
	type: 'object',
	properties: {
		roomId: {
			type: 'string',
		},
		departmentId: {
			type: 'string',
			nullable: true,
		},
	},
	required: ['roomId'],
	additionalProperties: false,
};

export const isPOSTLivechatInquiriesReturnAsInquiry = ajv.compile<POSTLivechatInquiriesReturnAsInquiry>(
	POSTLivechatInquiriesReturnAsInquirySchema,
);

const POSTLivechatInquiriesReturnAsInquirySuccessResponseSchema = {
	type: 'object',
	properties: {
		result: {
			type: 'boolean',
		},
		success: {
			type: 'boolean',
			enum: [true],
		},
	},
	additionalProperties: false,
};

export const POSTLivechatInquiriesReturnAsInquirySuccessResponse = ajv.compile<{ result: boolean }>(
	POSTLivechatInquiriesReturnAsInquirySuccessResponseSchema,
);

type GETDashboardTotalizers = {
	start: string;
	end: string;
	departmentId?: string;
};

const GETLivechatAnalyticsDashboardsConversationTotalizersParamsSchema = {
	type: 'object',
	properties: {
		start: {
			type: 'string',
			description: 'The start date.',
		},
		end: {
			type: 'string',
			description: 'The end date.',
		},
		departmentId: {
			type: 'string',
			nullable: true,
			description: 'The department ID.',
		},
	},
	additionalProperties: false,
	required: ['start', 'end'],
};

export const isGETDashboardTotalizerParams = ajvQuery.compile<GETDashboardTotalizers>(
	GETLivechatAnalyticsDashboardsConversationTotalizersParamsSchema,
);

type GETDashboardsAgentStatusParams = {
	departmentId?: string;
};

const GETLivechatAnalyticsDashboardsAgentStatusParamsSchema = {
	type: 'object',
	properties: {
		departmentId: {
			type: 'string',
			nullable: true,
			description: 'The department ID.',
		},
	},
	// FE is sending start/end params, since they use the same container for doing all calls.
	// This will prevent FE breaking, but's a TODO for an upcoming engday
	additionalProperties: true,
};

export const isGETDashboardsAgentStatusParams = ajvQuery.compile<GETDashboardsAgentStatusParams>(
	GETLivechatAnalyticsDashboardsAgentStatusParamsSchema,
);

type GETLivechatAnalyticsDashboardsChartDataParams = {
	chartName: string;
	start: string;
	end: string;
	departmentId?: string;
};

const GETLivechatAnalyticsDashboardsChartDataParamsSchema = {
	type: 'object',
	properties: {
		chartName: {
			type: 'string',
			description: 'Name of the analytics chart to return data for.',
		},
		start: {
			type: 'string',
			description: 'Start of the date range, as an ISO 8601 date and time.',
		},
		end: {
			type: 'string',
			description: 'End of the date range, as an ISO 8601 date and time.',
		},
		departmentId: {
			type: 'string',
			description: 'Only includes conversations of this department.',
		},
	},
	additionalProperties: false,
	required: ['chartName', 'start', 'end'],
};

export const isGETLivechatAnalyticsDashboardsChartDataParams = ajvQuery.compile<GETLivechatAnalyticsDashboardsChartDataParams>(
	GETLivechatAnalyticsDashboardsChartDataParamsSchema,
);

const GETLivechatAnalyticsDashboardsChartDataSuccess = {
	type: 'object',
	properties: {
		chartLabel: {
			type: 'string',
		},
		dataLabels: {
			type: 'array',
			items: {
				type: 'string',
			},
		},
		dataPoints: {
			type: 'array',
			items: {
				type: 'number',
			},
		},
		success: {
			type: 'boolean',
			enum: [true],
		},
	},
	additionalProperties: false,
};

export const GETLivechatAnalyticsDashboardsChartDataSuccessSchema = ajv.compile<{
	chartLabel: string;
	dataLabels: string[];
	dataPoints: number[];
}>(GETLivechatAnalyticsDashboardsChartDataSuccess);

type PUTLivechatPriority = { name: string } | { reset: boolean };
const PUTLivechatPrioritySchema = {
	oneOf: [
		{
			type: 'object',
			properties: {
				name: {
					type: 'string',
				},
			},
			required: ['name'],
			additionalProperties: false,
		},
		{
			type: 'object',
			properties: {
				reset: {
					type: 'boolean',
				},
			},
			required: ['reset'],
			additionalProperties: false,
		},
	],
};

export const isPUTLivechatPriority = ajv.compile<PUTLivechatPriority>(PUTLivechatPrioritySchema);

type POSTomnichannelIntegrations = {
	LivechatWebhookUrl?: string;
	LivechatSecretToken?: string;
	LivechatHttpTimeout?: number;
	LivechatWebhookOnStart?: boolean;
	LivechatWebhookOnClose?: boolean;
	LivechatWebhookOnChatTaken?: boolean;
	LivechatWebhookOnChatQueued?: boolean;
	LivechatWebhookOnForward?: boolean;
	LivechatWebhookOnOfflineMsg?: boolean;
	LivechatWebhookOnVisitorMessage?: boolean;
	LivechatWebhookOnAgentMessage?: boolean;
};

const POSTomnichannelIntegrationsSchema = {
	type: 'object',
	properties: {
		LivechatWebhookUrl: {
			type: 'string',
		},
		LivechatSecretToken: {
			type: 'string',
		},
		LivechatHttpTimeout: {
			type: 'number',
		},
		LivechatWebhookOnStart: {
			type: 'boolean',
		},
		LivechatWebhookOnClose: {
			type: 'boolean',
		},
		LivechatWebhookOnChatTaken: {
			type: 'boolean',
		},
		LivechatWebhookOnChatQueued: {
			type: 'boolean',
		},
		LivechatWebhookOnForward: {
			type: 'boolean',
		},
		LivechatWebhookOnOfflineMsg: {
			type: 'boolean',
		},
		LivechatWebhookOnVisitorMessage: {
			type: 'boolean',
		},
		LivechatWebhookOnAgentMessage: {
			type: 'boolean',
		},
	},
	required: [],
	additionalProperties: false,
};

export const isPOSTomnichannelIntegrations = ajv.compile<POSTomnichannelIntegrations>(POSTomnichannelIntegrationsSchema);

type POSTLivechatTranscriptRequestParams = {
	email: string;
	subject: string;
};

const POSTLivechatTranscriptRequestParamsSchema = {
	type: 'object',
	properties: {
		email: {
			type: 'string',
		},
		subject: {
			type: 'string',
		},
	},
	required: ['email', 'subject'],
	additionalProperties: false,
};

export const isPOSTLivechatTranscriptRequestParams = ajv.compile<POSTLivechatTranscriptRequestParams>(
	POSTLivechatTranscriptRequestParamsSchema,
);

type POSTLivechatTriggersParams = {
	name: string;
	description: string;
	enabled: boolean;
	runOnce: boolean;
	conditions: ILivechatTriggerCondition[];
	actions: ILivechatTriggerAction[];
	_id?: string;
};

const POSTLivechatTriggersParamsSchema = {
	type: 'object',
	properties: {
		name: {
			type: 'string',
		},
		description: {
			type: 'string',
		},
		enabled: {
			type: 'boolean',
		},
		runOnce: {
			type: 'boolean',
		},
		conditions: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					name: {
						type: 'string',
						enum: ['time-on-site', 'page-url', 'chat-opened-by-visitor', 'after-guest-registration'],
					},
					value: {
						type: 'string',
						nullable: true,
					},
				},
				required: ['name', 'value'],
				additionalProperties: false,
			},
			minItems: 1,
		},
		actions: {
			type: 'array',
			items: {
				oneOf: [
					{
						type: 'object',
						properties: {
							name: {
								type: 'string',
								enum: ['send-message'],
							},
							params: {
								type: 'object',
								nullable: true,
								properties: {
									sender: {
										type: 'string',
										enum: ['queue', 'custom'],
									},
									msg: {
										type: 'string',
									},
									name: {
										type: 'string',
										nullable: true,
									},
								},
								required: ['sender', 'msg'],
								additionalProperties: false,
							},
						},
						required: ['name'],
						additionalProperties: false,
					},
					{
						type: 'object',
						properties: {
							name: {
								type: 'string',
								enum: ['use-external-service'],
							},
							params: {
								type: 'object',
								nullable: true,
								properties: {
									sender: {
										type: 'string',
										enum: ['queue', 'custom'],
									},
									name: {
										type: 'string',
										nullable: true,
									},
									serviceUrl: {
										type: 'string',
									},
									serviceTimeout: {
										type: 'number',
									},
									serviceFallbackMessage: {
										type: 'string',
									},
								},
								required: ['serviceUrl', 'serviceTimeout', 'serviceFallbackMessage'],
								additionalProperties: false,
							},
						},
						required: ['name'],
						additionalProperties: false,
					},
				],
			},
			minItems: 1,
		},
		_id: {
			type: 'string',
			nullable: true,
		},
	},
	required: ['name', 'description', 'enabled', 'runOnce', 'conditions', 'actions'],
	additionalProperties: false,
};

export const isPOSTLivechatTriggersParams = ajv.compile<POSTLivechatTriggersParams>(POSTLivechatTriggersParamsSchema);

type POSTLivechatAppearanceParams = {
	_id: string;
	value: string | boolean | number | string[];
}[];

const POSTLivechatAppearanceParamsSchema = {
	type: 'array',
	items: {
		type: 'object',
		properties: {
			_id: {
				type: 'string',
			},
			value: {
				// Be careful with anyOf - https://github.com/ajv-validator/ajv/issues/1140
				type: ['string', 'boolean', 'number', 'array'],
			},
		},
		required: ['_id', 'value'],
		additionalProperties: false,
	},
	minItems: 1,
};

export const isPOSTLivechatAppearanceParams = ajv.compile<POSTLivechatAppearanceParams>(POSTLivechatAppearanceParamsSchema);

type GETDashboardConversationsByType = {
	start: string;
	end: string;
	sort?: string;
};

const GETDashboardConversationsByTypeSchema = {
	type: 'object',
	properties: {
		start: {
			type: 'string',
			description: 'The start date, as `YYYY-MM-DD` or an ISO 8601 date-time.',
		},
		end: {
			type: 'string',
			description: 'The end date, as `YYYY-MM-DD` or an ISO 8601 date-time.',
		},
		sort: {
			type: 'string',
			description:
				'Not used by the `conversations-by-source` and `conversations-by-status` dashboards. JSON object of fields to order the grouped results by, with 1 for ascending and -1 for descending.',
		},
	},
	required: ['start', 'end'],
	additionalProperties: false,
};

export const isGETDashboardConversationsByType = ajv.compile<GETDashboardConversationsByType>(GETDashboardConversationsByTypeSchema);

type LivechatAnalyticsAgentOverviewProps = {
	name: string;
	from: string;
	to: string;
	departmentId?: string;
};

const LivechatAnalyticsAgentOverviewPropsSchema = {
	type: 'object',
	properties: {
		name: {
			type: 'string',
			description: `The data that you want to get. The available options are:
* \`Total_conversations\`
* \`Avg_chat_duration\`
* \`Total_messages\`
* \`Avg_first_response_time\`
* \`Best_first_response_time\`
* \`Avg_response_time\`
* \`Avg_reaction_time\``,
		},
		from: {
			type: 'string',
			description: 'The start date',
		},
		to: {
			type: 'string',
			description: 'The end date',
		},
		departmentId: {
			type: 'string',
			nullable: true,
			description: 'The department ID to return results for.',
		},
	},
	required: ['name', 'from', 'to'],
	additionalProperties: false,
};

export const isLivechatAnalyticsAgentOverviewProps = ajvQuery.compile<LivechatAnalyticsAgentOverviewProps>(
	LivechatAnalyticsAgentOverviewPropsSchema,
);

type LivechatAnalyticsOverviewProps = {
	name: string;
	from: string;
	to: string;
	departmentId?: string;
};

const LivechatAnalyticsOverviewPropsSchema = {
	type: 'object',
	properties: {
		name: {
			type: 'string',
			description: 'The data that you want to get. The available options are: `Productivity`, `Conversations`',
		},
		from: {
			type: 'string',
			description: 'The start date',
		},
		to: {
			type: 'string',
			description: 'The end date',
		},
		departmentId: {
			type: 'string',
			nullable: true,
			description: 'The department ID to return results for.',
		},
	},
	required: ['name', 'from', 'to'],
	additionalProperties: false,
};

export const isLivechatAnalyticsOverviewProps = ajvQuery.compile<LivechatAnalyticsOverviewProps>(LivechatAnalyticsOverviewPropsSchema);

type LivechatTriggerWebhookTestParams = {
	webhookUrl: string;
	timeout: number;
	fallbackMessage: string;
	extraData: {
		key: string;
		value: string;
	}[];
};

const LivechatTriggerWebhookTestParamsSchema = {
	type: 'object',
	properties: {
		webhookUrl: {
			type: 'string',
		},
		timeout: {
			type: 'number',
		},
		fallbackMessage: {
			type: 'string',
		},
		extraData: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					key: {
						type: 'string',
					},
					value: {
						type: 'string',
					},
				},
				required: ['key', 'value'],
				additionalProperties: false,
			},
			nullable: true,
		},
	},
	required: ['webhookUrl', 'timeout', 'fallbackMessage'],
	additionalProperties: false,
};

export const isLivechatTriggerWebhookTestParams = ajv.compile<LivechatTriggerWebhookTestParams>(LivechatTriggerWebhookTestParamsSchema);

type LivechatTriggerWebhookCallParams = {
	token: string;
	extraData?: {
		key: string;
		value: string;
	}[];
};

const LivechatTriggerWebhookCallParamsSchema = {
	type: 'object',
	properties: {
		token: {
			type: 'string',
		},
		extraData: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					key: {
						type: 'string',
					},
					value: {
						type: 'string',
					},
				},
				required: ['key', 'value'],
				additionalProperties: false,
			},
			nullable: true,
		},
	},
	required: ['token'],
	additionalProperties: false,
};

export const isLivechatTriggerWebhookCallParams = ajv.compile<LivechatTriggerWebhookCallParams>(LivechatTriggerWebhookCallParamsSchema);

type POSTLivechatRoomsCloseAll =
	| {
			departmentIds?: string[];
	  }
	| undefined;

const POSTLivechatRoomsCloseAllSchema = {
	type: 'object',
	properties: {
		departmentIds: {
			type: 'array',
			items: {
				type: 'string',
			},
			nullable: true,
		},
	},
	required: [],
	nullable: true,
	additionalProperties: false,
};

export const isPOSTLivechatRoomsCloseAll = ajv.compile<POSTLivechatRoomsCloseAll>(POSTLivechatRoomsCloseAllSchema);

const POSTLivechatRoomsCloseAllSuccessResponseSchema = {
	type: 'object',
	properties: {
		removedRooms: {
			type: 'number',
		},
		success: {
			type: 'boolean',
			enum: [true],
		},
	},
	required: ['removedRooms'],
	additionalProperties: false,
};

export const isPOSTLivechatRoomsCloseAllSuccessResponse = ajv.compile<{ removedRooms: number }>(
	POSTLivechatRoomsCloseAllSuccessResponseSchema,
);

type POSTLivechatRemoveRoomParams = {
	roomId: string;
};

const POSTLivechatRemoveRoomParamsSchema = {
	type: 'object',
	properties: {
		roomId: {
			type: 'string',
		},
	},
	required: ['roomId'],
	additionalProperties: false,
};

export const isPOSTLivechatRemoveRoomParams = ajv.compile<POSTLivechatRemoveRoomParams>(POSTLivechatRemoveRoomParamsSchema);

const POSTLivechatRemoveRoomSuccessSchema = {
	type: 'object',
	properties: {
		success: {
			type: 'boolean',
			enum: [true],
		},
	},
	additionalProperties: false,
};

export const POSTLivechatRemoveRoomSuccess = ajv.compile<void>(POSTLivechatRemoveRoomSuccessSchema);

const POSTLivechatSaveCustomFieldsSchema = {
	type: 'object',
	properties: {
		customFieldId: {
			type: 'string',
			nullable: true,
		},
		customFieldData: {
			type: 'object',
			properties: {
				field: {
					type: 'string',
					pattern: '^[0-9a-zA-Z_-]+$',
				},
				label: {
					type: 'string',
				},
				scope: {
					type: 'string',
					enum: ['visitor', 'room'],
				},
				visibility: {
					type: 'string',
				},
				type: {
					type: 'string',
					nullable: true,
				},
				regexp: {
					type: 'string',
					nullable: true,
				},
				required: {
					type: 'boolean',
					nullable: true,
				},
				defaultValue: {
					type: 'string',
					nullable: true,
				},
				options: {
					type: 'string',
					nullable: true,
				},
				public: {
					type: 'boolean',
					nullable: true,
				},
				searchable: {
					type: 'boolean',
					nullable: true,
				},
			},
			required: ['field', 'label', 'scope', 'visibility'],
		},
	},
	additionalProperties: false,
};

export const isPOSTLivechatSaveCustomFieldsParams = ajv.compile<{
	customFieldId: string | null;
	customFieldData: Omit<ILivechatCustomField, '_id' | '_updatedAt'> & { field: string };
}>(POSTLivechatSaveCustomFieldsSchema);

const POSTLivechatSaveCustomFieldSuccessSchema = {
	type: 'object',
	properties: {
		success: {
			type: 'boolean',
			enum: [true],
		},
		customField: {
			type: 'object',
			properties: {
				label: {
					type: 'string',
				},
				scope: {
					type: 'string',
					enum: ['visitor', 'room'],
				},
				visibility: {
					type: 'string',
				},
				type: {
					type: 'string',
					nullable: true,
				},
				regexp: {
					type: 'string',
					nullable: true,
				},
				required: {
					type: 'boolean',
					nullable: true,
				},
				defaultValue: {
					type: 'string',
					nullable: true,
				},
				options: {
					type: 'string',
					nullable: true,
				},
				public: {
					type: 'boolean',
					nullable: true,
				},
				searchable: {
					type: 'boolean',
					nullable: true,
				},
			},
		},
	},
	additionalProperties: false,
};

export const POSTLivechatSaveCustomFieldSuccess = ajv.compile<{ customField: ILivechatCustomField }>(
	POSTLivechatSaveCustomFieldSuccessSchema,
);

type POSTLivechatRemoveCustomFields = {
	customFieldId: string;
};

const POSTLivechatRemoveCustomFieldsSchema = {
	type: 'object',
	properties: {
		customFieldId: {
			type: 'string',
		},
	},
	required: ['customFieldId'],
	additionalProperties: false,
};

export const isPOSTLivechatRemoveCustomFields = ajv.compile<POSTLivechatRemoveCustomFields>(POSTLivechatRemoveCustomFieldsSchema);

const POSTLivechatRemoveCustomFieldSuccessSchema = {
	type: 'object',
	properties: {
		success: {
			type: 'boolean',
			enum: [true],
		},
	},
	additionalProperties: false,
};

export const POSTLivechatRemoveCustomFieldSuccess = ajv.compile<void>(POSTLivechatRemoveCustomFieldSuccessSchema);

export type ILivechatContactWithManagerData = Omit<ILivechatContact, 'contactManager'> & {
	contactManager?: Pick<IUser, '_id' | 'name' | 'username'>;
};

export type OmnichannelEndpoints = {
	'/v1/livechat/departments.by-unit/': {
		GET: (params: LivechatDepartmentsByUnitProps) => PaginatedResult<{
			departments: ILivechatDepartment[];
		}>;
	};

	// For some reason, when using useEndpointData with POST, it's not able to detect the actual type of a path with path params
	// So, we need to define the type of the path params here
	'/v1/livechat/users/manager': {
		GET: (params: LivechatUsersManagerGETProps) => PaginatedResult<{
			users: ILivechatAgent[];
		}>;
		POST: (params: POSTLivechatUsersTypeProps) => { success: boolean };
	};

	'/v1/livechat/users/user': {
		GET: (params: LivechatUsersManagerGETProps) => PaginatedResult<{
			users: ILivechatAgent[];
		}>;
		POST: (params: POSTLivechatUsersTypeProps) => { success: boolean };
	};
	'/v1/livechat/users/manager/:_id': {
		GET: () => { user: Pick<ILivechatAgent, '_id' | 'username' | 'name' | 'status' | 'statusLivechat' | 'emails' | 'livechat'> | null };
		DELETE: () => void;
	};
	'/v1/livechat/users/user/:_id': {
		GET: () => { user: Pick<ILivechatAgent, '_id' | 'username' | 'name' | 'status' | 'statusLivechat' | 'emails' | 'livechat'> | null };
		DELETE: () => void;
	};

	'/v1/livechat/users/agent': {
		GET: (
			params: PaginatedRequest<{ text?: string; onlyAvailable?: boolean; excludeId?: string; showIdleAgents?: boolean }>,
		) => PaginatedResult<{
			users: (ILivechatAgent & { departments: string[] })[];
		}>;
		POST: (params: LivechatUsersManagerPOSTProps) => { success: boolean };
	};

	'/v1/livechat/users/agent/:_id': {
		GET: (
			params?: PaginatedRequest<{
				text: string;
			}>,
		) => { user: Pick<ILivechatAgent, '_id' | 'username' | 'name' | 'status' | 'statusLivechat' | 'emails' | 'livechat'> };
		DELETE: () => { success: boolean };
	};

	'/v1/livechat/visitor': {
		POST: (params: { visitor: ILivechatVisitorDTO }) => {
			visitor: ILivechatVisitor;
		};
	};

	'/v1/livechat/visitor/:token': {
		GET: (params?: LivechatVisitorTokenGet) => { visitor: ILivechatVisitor };
		DELETE: (params: LivechatVisitorTokenDelete) => {
			visitor: { _id: string; ts: string };
		};
	};

	'/v1/livechat/visitor.status': {
		POST: (params: LivechatVisitorStatus) => {
			token: string;
			status: string;
		};
	};

	'/v1/livechat/agents/:uid/departments': {
		GET: (params: { enableDepartmentsOnly: 'true' | 'false' | '0' | '1' }) => { departments: ILivechatDepartmentAgents[] };
	};

	'/v1/livechat/agent.info/:rid/:token': {
		GET: () => { agent: ILivechatAgent | { hiddenInfo: true } };
	};
	'/v1/livechat/agent.next/:token': {
		GET: (params: GETAgentNextToken) => { agent: ILivechatAgent | { hiddenInfo: true } } | void;
	};
	'/v1/livechat/config': {
		GET: (params: GETLivechatConfigParams) => {
			config: { [k: string]: string | boolean } & { room?: IOmnichannelRoom; agent?: ILivechatAgent };
		};
	};
	'/v1/livechat/custom.field': {
		POST: (params: POSTLivechatCustomFieldParams) => { field: { key: string; value: string; overwrite: boolean } };
	};
	'/v1/livechat/custom.fields': {
		POST: (params: POSTLivechatCustomFieldsParams) => { fields: { Key: string; value: string; overwrite: boolean }[] };
	};
	'/v1/livechat/transcript': {
		POST: (params: POSTLivechatTranscriptParams) => { message: string };
	};
	'/v1/livechat/offline.message': {
		POST: (params: POSTLivechatOfflineMessageParams) => { message: string };
	};
	'/v1/livechat/page.visited': {
		POST: (params: POSTLivechatPageVisitedParams) => { page: Pick<IOmnichannelSystemMessage, 'msg' | 'navigation'> } | void;
	};
	'/v1/livechat/message': {
		POST: (params: POSTLivechatMessageParams) => { message: IMessage };
	};
	'/v1/livechat/message/:_id': {
		GET: (parms: GETLivechatMessageIdParams) => { message: IMessage | void };
		PUT: (params: PUTLivechatMessageIdParams) => { message: IMessage | void };
		DELETE: (params: DELETELivechatMessageIdParams) => { message: Pick<Serialized<IMessage>, 'ts' | '_id'> };
	};
	'/v1/livechat/messages.history/:rid': {
		GET: (params: GETLivechatMessagesHistoryRidParams) => { messages: IMessage[] };
	};
	'/v1/livechat/room': {
		GET: (params: GETLivechatRoomParams) => { room: IOmnichannelRoom; newRoom: boolean } | IOmnichannelRoom;
	};
	'/v1/livechat/room.close': {
		POST: (params: POSTLivechatRoomCloseParams) => { rid: string; comment: string };
	};
	'/v1/livechat/visitor/department.transfer': {
		POST: (params: POSTLivechatVisitorDepartmentTransferParams) => { success: boolean };
	};
	'/v1/livechat/room.survey': {
		POST: (params: POSTLivechatRoomSurveyParams) => { rid: string; data: unknown };
	};
	'/v1/livechat/upload/:rid': {
		POST: (params: { file: File }) => IMessage & { newRoom: boolean; showConnecting: boolean };
	};
	'/v1/livechat/triggers/:_id/external-service/call': {
		POST: (params: LivechatTriggerWebhookCallParams) => {
			triggerId: string;
			response: { statusCode: number; contents: { msg: string; order: number }[] };
		};
	};
} & {
	// EE
};
