import type { ITypingOptions } from '@rocket.chat/apps-engine/definition/accessors/INotifier';
import type { IMessage, Reaction } from '@rocket.chat/apps-engine/definition/messages';
import type { IRoom } from '@rocket.chat/apps-engine/definition/rooms';
import type { IUser } from '@rocket.chat/apps-engine/definition/users';
import { z } from 'zod';

import { request, shaped, type } from '../../rpc/contract';
import { Ref } from './shared';

const messageShape = shaped<IMessage>()({ room: Ref, sender: Ref });
/** A change set: it carries the id and the editor, and only the fields that changed besides them. */
const messageChangesShape = shaped<IMessage>()({ id: z.string(), editor: Ref });
const userShape = shaped<IUser>()({ id: z.string() });
const roomShape = shaped<IRoom>()({ id: z.string() });
const optionsShape = shaped<ITypingOptions & { isTyping: boolean }>()({ id: z.string(), isTyping: z.boolean() });

const reaction = z.custom<Reaction>((value) => typeof value === 'string');

/** The calls that need the `message.write` permission answer `undefined` when the app lacks it. */
export const message = {
	create: request({
		input: z.strictObject({ message: messageShape }),
		output: type<string | undefined>(),
	}),
	update: request({
		input: z.strictObject({ message: messageChangesShape }),
		output: type<void>(),
	}),
	notifyUser: request({
		input: z.strictObject({ user: userShape, message: messageShape }),
		output: type<void>(),
	}),
	notifyRoom: request({
		input: z.strictObject({ room: roomShape, message: messageShape }),
		output: type<void>(),
	}),
	typing: request({
		input: z.strictObject({ options: optionsShape }),
		output: type<void>(),
	}),
	getById: request({
		input: z.strictObject({ messageId: z.string() }),
		output: type<IMessage | undefined>(),
	}),
	delete: request({
		input: z.strictObject({ message: messageShape, user: userShape }),
		output: type<void>(),
	}),
	addReaction: request({
		input: z.strictObject({ messageId: z.string(), userId: z.string(), reaction }),
		output: type<void>(),
	}),
	removeReaction: request({
		input: z.strictObject({ messageId: z.string(), userId: z.string(), reaction }),
		output: type<void>(),
	}),
};
