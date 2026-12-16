import type { RocketChatAssociationRecord } from '@rocket.chat/apps-engine/definition/metadata';
import { z } from 'zod';

import { request, type } from '../../rpc/contract';

/** An association record arrives as its two fields, without its methods. */
const association = z.looseObject({ model: z.string(), id: z.string() }) as unknown as z.ZodType<RocketChatAssociationRecord>;

/** The record an app stores, which the host keeps as it is. */
const data = z.custom<object>((value) => typeof value === 'object' && value !== null);

/** The persistent storage of an app. The host keeps the records of each app apart by the app id of the connection. */
export const persistence = {
	create: request({
		input: z.strictObject({ data }),
		output: type<string | undefined>(),
	}),
	createWithAssociations: request({
		input: z.strictObject({ data, associations: z.array(association) }),
		output: type<string | undefined>(),
	}),
	readById: request({
		input: z.strictObject({ id: z.string() }),
		output: type<object | undefined>(),
	}),
	readByAssociations: request({
		input: z.strictObject({ associations: z.array(association) }),
		output: type<object[] | undefined>(),
	}),
	remove: request({
		input: z.strictObject({ id: z.string() }),
		output: type<object | undefined>(),
	}),
	removeByAssociations: request({
		input: z.strictObject({ associations: z.array(association) }),
		output: type<object[] | undefined>(),
	}),
	update: request({
		input: z.strictObject({ id: z.string(), data, upsert: z.boolean() }),
		output: type<string | undefined>(),
	}),
	updateByAssociations: request({
		input: z.strictObject({ associations: z.array(association), data, upsert: z.boolean() }),
		output: type<string | undefined>(),
	}),
};
