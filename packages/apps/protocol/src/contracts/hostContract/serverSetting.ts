import type { ISetting } from '@rocket.chat/apps-engine/definition/settings';
import { z } from 'zod';

import { request, shaped, type } from '../../rpc/contract';

const settingShape = shaped<ISetting>()({ id: z.string() });

/** The workspace settings an app reads and changes. */
export const serverSetting = {
	getOneById: request({
		input: z.strictObject({ id: z.string() }),
		output: type<ISetting | undefined>(),
	}),
	hideGroup: request({
		input: z.strictObject({ name: z.string() }),
		output: type<void>(),
	}),
	hideSetting: request({
		input: z.strictObject({ id: z.string() }),
		output: type<void>(),
	}),
	isReadableById: request({
		input: z.strictObject({ id: z.string() }),
		output: type<boolean | undefined>(),
	}),
	updateOne: request({
		input: z.strictObject({ setting: settingShape }),
		output: type<void>(),
	}),
	incrementValue: request({
		input: z.strictObject({ id: z.string(), value: z.number() }),
		output: type<void>(),
	}),
};
