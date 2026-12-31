import type { IUserE2EKey } from '@rocket.chat/core-typings';

import { ajv } from '../Ajv';

export type e2eSetUserPublicAndPrivateKeysParamsPOST = {
	public_key?: string;
	private_key?: string;
	force?: boolean;
	keys?: IUserE2EKey[];
};

export const e2eKeyTypes = ['rsa', 'mlkem1024'];

export const e2eUserKeySchema = {
	type: 'object',
	properties: {
		type: { type: 'string', enum: e2eKeyTypes },
		public_key: { type: 'string' },
		private_key: { type: 'string' },
	},
	required: ['type', 'public_key', 'private_key'],
	additionalProperties: false,
};

const e2eSetUserPublicAndPrivateKeysParamsPOSTSchema = {
	type: 'object',
	properties: {
		public_key: {
			type: 'string',
			deprecated: true,
		},
		private_key: {
			type: 'string',
			deprecated: true,
		},
		force: {
			type: 'boolean',
		},
		keys: {
			type: 'array',
			items: e2eUserKeySchema,
		},
	},
	additionalProperties: false,
};

export const ise2eSetUserPublicAndPrivateKeysParamsPOST = ajv.compile<e2eSetUserPublicAndPrivateKeysParamsPOST>(
	e2eSetUserPublicAndPrivateKeysParamsPOSTSchema,
);
