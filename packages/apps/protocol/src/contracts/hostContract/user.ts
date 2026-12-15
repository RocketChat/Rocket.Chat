import type { IUser, IUserCreationOptions, UserType } from '@rocket.chat/apps-engine/definition/users';
import { z } from 'zod';

import { request, shaped, type } from '../../rpc/contract';
import { userShape } from './shared';

/** A new user is a descriptor that always carries the username and the name. */
const newUserShape = shaped<Partial<IUser>>()({ username: z.string(), name: z.string() });

const creationOptions: z.ZodType<IUserCreationOptions> = z.strictObject({
	avatarUrl: z.string().optional(),
	joinDefaultChannels: z.boolean().optional(),
	verified: z.boolean().optional(),
	requirePasswordChange: z.boolean().optional(),
	sendWelcomeEmail: z.boolean().optional(),
});

/** The fields that the user updater changes, one set of them for each call. */
const updates: z.ZodType<Pick<Partial<IUser>, 'statusText' | 'status' | 'bio' | 'customFields'>> = z.strictObject({
	statusText: z.string().optional(),
	status: z.string().optional(),
	bio: z.string().optional(),
	customFields: z.record(z.string(), z.any()).optional(),
});

const activeState: z.ZodType<Pick<IUser, 'statusDefault' | 'statusSource' | 'statusText' | 'statusExpiresAt' | 'statusId'>> =
	z.strictObject({
		statusDefault: z.string().optional(),
		statusSource: z.enum(['internal', 'external', 'manual']).optional(),
		statusText: z.string().optional(),
		statusExpiresAt: z.date().optional(),
		statusId: z.string().optional(),
	});

const botOrApp = z.custom<UserType.BOT | UserType.APP>((value) => value === 'bot' || value === 'app');

export const user = {
	getById: request({
		input: z.strictObject({ id: z.string() }),
		output: type<IUser | undefined>(),
	}),
	getByUsername: request({
		input: z.strictObject({ username: z.string() }),
		output: type<IUser | undefined>(),
	}),
	getBySipExtension: request({
		input: z.strictObject({ extension: z.string() }),
		output: type<IUser | undefined>(),
	}),
	getAppUser: request({
		input: z.strictObject({}),
		output: type<IUser | undefined>(),
	}),
	create: request({
		input: z.strictObject({ data: newUserShape, options: creationOptions.optional() }),
		output: type<string | undefined>(),
	}),
	update: request({
		input: z.strictObject({ user: userShape, updates }),
		output: type<boolean | undefined>(),
	}),
	getUserUnreadMessageCount: request({
		input: z.strictObject({ uid: z.string() }),
		output: type<number | undefined>(),
	}),
	getUserRoomIds: request({
		input: z.strictObject({ userId: z.string() }),
		output: type<string[] | undefined>(),
	}),
	deleteUsersCreatedByApp: request({
		input: z.strictObject({ targetAppId: z.string(), type: botOrApp }),
		output: type<boolean | undefined>(),
	}),
	deactivate: request({
		input: z.strictObject({ userId: z.string(), confirmRelinquish: z.boolean() }),
		output: type<boolean | undefined>(),
	}),
	setActiveState: request({
		input: z.strictObject({ userId: z.string(), state: activeState }),
		output: type<void>(),
	}),
	endActiveState: request({
		input: z.strictObject({ userId: z.string(), statusId: z.string().optional() }),
		output: type<void>(),
	}),
};
