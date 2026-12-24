import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { IRoomSchema } from '@rocket.chat/core-typings';
import { ajv } from '@rocket.chat/rest-typings';

import './ajv';

describe('Matrix room responses', () => {
	const validate = ajv.compile({ $ref: '#/components/schemas/IRoom' });
	const group = { _id: 'room', _updatedAt: '2025-01-02T03:04:05.000Z', t: 'p', msgs: 0, usersCount: 1, u: { _id: 'owner' } };
	const pending = { version: 1 };
	const complete = { ...pending, mrid: '!group:example.org', origin: 'example.org' };
	const encryption = { algorithm: 'm.megolm.v1.aes-sha2', rotation_period_ms: 5000, rotation_period_msgs: 10 };

	it('accepts local groups and both stages of Matrix provisioning with or without encryption', () => {
		assert.equal(validate(group), true);
		for (const federation of [pending, { ...pending, encryption }, complete, { ...complete, encryption }]) {
			const room = { ...group, federated: true, federation };
			assert.deepEqual(IRoomSchema.parse(room).federation, federation);
			assert.equal(validate(room), true, ajv.errorsText(validate.errors));
		}
	});

	it('rejects partial identities and malformed encryption in both schemas', () => {
		for (const federation of [
			{},
			{ ...pending, mrid: complete.mrid },
			{ ...pending, origin: complete.origin },
			{ ...pending, encryption: {} },
			{ ...complete, encryption: { ...encryption, rotation_period_msgs: 'invalid' } },
		]) {
			const room = { ...group, federated: true, federation };
			assert.equal(IRoomSchema.safeParse(room).success, false);
			assert.equal(validate(room), false);
		}
	});
});
