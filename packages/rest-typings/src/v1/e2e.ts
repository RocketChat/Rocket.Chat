import type { IRoom, ISubscription, IUser, IUserE2EKey, IUserE2EPublicKey } from '@rocket.chat/core-typings';

import { ajv, ajvQuery } from './Ajv';
import { e2eUserKeySchema } from './e2e/e2eSetUserPublicAndPrivateKeysParamsPOST';
import type { e2eSetUserPublicAndPrivateKeysParamsPOST } from './e2e/e2eSetUserPublicAndPrivateKeysParamsPOST';

type E2eSetRoomKeyIdProps = {
	rid: string;
	keyID: string;
	key?: string;
};

const E2eSetRoomKeyIdSchema = {
	type: 'object',
	properties: {
		rid: {
			type: 'string',
		},
		keyID: {
			type: 'string',
		},
		key: {
			type: 'string',
		},
	},
	required: ['rid', 'keyID'],
	additionalProperties: false,
};

export const isE2eSetRoomKeyIdProps = ajv.compile<E2eSetRoomKeyIdProps>(E2eSetRoomKeyIdSchema);

type e2eGetUsersOfRoomWithoutKeyParamsGET = {
	rid: string;
};

const e2eGetUsersOfRoomWithoutKeyParamsGETSchema = {
	type: 'object',
	properties: {
		rid: {
			type: 'string',
			description: 'The room ID.',
		},
	},
	additionalProperties: false,
	required: ['rid'],
};

export const ise2eGetUsersOfRoomWithoutKeyParamsGET = ajv.compile<e2eGetUsersOfRoomWithoutKeyParamsGET>(
	e2eGetUsersOfRoomWithoutKeyParamsGETSchema,
);

type e2eUpdateGroupKeyParamsPOST = {
	uid: string;
	rid: string;
	key: string;
};

const e2eUpdateGroupKeyParamsPOSTSchema = {
	type: 'object',
	properties: {
		uid: {
			type: 'string',
		},
		rid: {
			type: 'string',
		},
		key: {
			type: 'string',
		},
	},
	additionalProperties: false,
	required: ['uid', 'rid', 'key'],
};

export const ise2eUpdateGroupKeyParamsPOST = ajv.compile<e2eUpdateGroupKeyParamsPOST>(e2eUpdateGroupKeyParamsPOSTSchema);

type E2EFetchUsersWaitingForGroupKeyProps = { roomIds: string[] };

const E2EFetchUsersWaitingForGroupKeySchema = {
	type: 'object',
	properties: {
		roomIds: {
			type: 'array',
			items: {
				type: 'string',
			},
			description:
				'The IDs of the rooms to check. To check several rooms, repeat the parameter, for example `roomIds=wCiXndNp5NqNY3uCc&roomIds=GENERAL`.',
		},
	},
	required: ['roomIds'],
	additionalProperties: false,
};

export const isE2EFetchUsersWaitingForGroupKeyProps = ajvQuery.compile<E2EFetchUsersWaitingForGroupKeyProps>(
	E2EFetchUsersWaitingForGroupKeySchema,
);

type E2EProvideUsersGroupKeyProps = {
	usersSuggestedGroupKeys: Record<IRoom['_id'], { _id: IUser['_id']; key: string; oldKeys: ISubscription['suggestedOldRoomKeys'] }[]>;
};

const E2EProvideUsersGroupKeySchema = {
	type: 'object',
	properties: {
		usersSuggestedGroupKeys: {
			type: 'object',
			additionalProperties: {
				type: 'array',
				items: {
					type: 'object',
					properties: {
						_id: { type: 'string' },
						key: { type: 'string' },
						oldKeys: {
							type: 'array',
							items: {
								type: 'object',
								properties: { e2eKeyId: { type: 'string' }, ts: { type: 'string' }, E2EKey: { type: 'string' } },
							},
						},
					},
					required: ['_id', 'key'],
					additionalProperties: false,
				},
			},
		},
	},
	required: ['usersSuggestedGroupKeys'],
	additionalProperties: false,
};

export const isE2EProvideUsersGroupKeyProps = ajv.compile<E2EProvideUsersGroupKeyProps>(E2EProvideUsersGroupKeySchema);

type E2EResetRoomKeyProps = {
	rid: string;
	e2eKey: string;
	e2eKeyId: string;
	currentE2eKeyId?: string;
};

const E2EResetRoomKeySchema = {
	type: 'object',
	properties: {
		rid: {
			type: 'string',
		},
		e2eKey: {
			type: 'string',
		},
		e2eKeyId: {
			type: 'string',
		},
		currentE2eKeyId: {
			type: 'string',
			minLength: 1,
		},
	},
	required: ['rid', 'e2eKey', 'e2eKeyId'],
	additionalProperties: false,
};

export const isE2EResetRoomKeyProps = ajv.compile<E2EResetRoomKeyProps>(E2EResetRoomKeySchema);

export const isE2eUserKeyProps = ajv.compile<IUserE2EKey>({
	...e2eUserKeySchema,
	properties: { ...e2eUserKeySchema.properties, type: { type: 'string', enum: ['xwing'] } },
});

// Public mirror of the implementation-derived routes (apps/meteor/server/api/v1/e2e.ts,
// `ExtractRoutesFromAPI<typeof e2eEndpoints>`). Kept identical so the two declarations
// merge without TS2320, and so SDK/external consumers that don't compile apps/meteor keep these routes.
export type E2eEndpoints = {
	'/v1/e2e.setRoomKeyID': {
		POST: (params: E2eSetRoomKeyIdProps) => void;
	};
	'/v1/e2e.requestSubscriptionKeys': {
		POST: (params?: never) => void;
	};
	'/v1/e2e.fetchMyKeys': {
		GET: (params?: never) => { public_key?: string; private_key?: string; keys?: IUserE2EKey[] };
	};
	'/v1/e2e.getUsersOfRoomWithoutKey': {
		GET: (params: e2eGetUsersOfRoomWithoutKeyParamsGET) => { users: Pick<IUser, '_id' | 'e2e'>[] };
	};
	'/v1/e2e.rejectSuggestedGroupKey': {
		POST: (params: e2eGetUsersOfRoomWithoutKeyParamsGET) => void;
	};
	'/v1/e2e.acceptSuggestedGroupKey': {
		POST: (params: e2eGetUsersOfRoomWithoutKeyParamsGET) => void;
	};
	'/v1/e2e.fetchUsersWaitingForGroupKey': {
		GET: (params: E2EFetchUsersWaitingForGroupKeyProps) => {
			usersWaitingForE2EKeys: Record<IRoom['_id'], { _id: IUser['_id']; public_key: string; keys?: IUserE2EPublicKey[] }[]>;
		};
	};
	'/v1/e2e.updateGroupKey': {
		POST: (params: e2eUpdateGroupKeyParamsPOST) => void;
	};
	'/v1/e2e.provideUsersSuggestedGroupKeys': {
		POST: (params: E2EProvideUsersGroupKeyProps) => void;
	};
	'/v1/e2e.resetRoomKey': {
		POST: (params: E2EResetRoomKeyProps) => void;
	};
	'/v1/e2e.setUserPublicAndPrivateKeys': {
		POST: (params: e2eSetUserPublicAndPrivateKeysParamsPOST) => void;
	};
	'/v1/e2e.addUserKey': {
		POST: (params: IUserE2EKey) => { key: IUserE2EKey };
	};
};
