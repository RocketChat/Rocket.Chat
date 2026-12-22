import * as z from 'zod';

import { OptionSchema } from '../blocks/Option.js';
import { OptionGroupSchema } from '../blocks/OptionGroup.js';
import { keyMayBeMissing } from '../keyMayBeMissing.js';
import { ViewSchema } from '../surfaces/View.js';

export const MessageBlockActionUserInteractionSchema = z.object({
	type: z.literal('blockAction'),
	actionId: z.string(),
	payload: z.object({
		blockId: z.string(),
		value: keyMayBeMissing(z.unknown()),
	}),
	container: z.object({
		type: z.literal('message'),
		id: z.string(),
	}),
	mid: z.string(),
	tmid: z.string().optional(),
	rid: z.string(),
	triggerId: z.string(),
});

export type MessageBlockActionUserInteraction = z.infer<typeof MessageBlockActionUserInteractionSchema>;

export const ViewBlockActionUserInteractionSchema = z.object({
	type: z.literal('blockAction'),
	actionId: z.string(),
	payload: z.object({
		blockId: z.string(),
		value: keyMayBeMissing(z.unknown()),
	}),
	container: z.object({
		type: z.literal('view'),
		id: z.string(),
	}),
	rid: z.string().optional(),
	triggerId: z.string(),
});

export type ViewBlockActionUserInteraction = z.infer<typeof ViewBlockActionUserInteractionSchema>;

export const MessageBlockSuggestionUserInteractionSchema = z.object({
	type: z.literal('blockSuggestion'),
	actionId: z.string(),
	blockId: z.string(),
	appId: z.string(),
	/** What the user has typed so far. */
	value: z.string(),
	container: z.object({
		type: z.literal('message'),
		id: z.string(),
	}),
	mid: z.string(),
	tmid: z.string().optional(),
	rid: z.string(),
	triggerId: z.string(),
});

export type MessageBlockSuggestionUserInteraction = z.infer<typeof MessageBlockSuggestionUserInteractionSchema>;

export const ViewBlockSuggestionUserInteractionSchema = z.object({
	type: z.literal('blockSuggestion'),
	actionId: z.string(),
	blockId: z.string(),
	appId: z.string(),
	/** What the user has typed so far. */
	value: z.string(),
	container: z.object({
		type: z.literal('view'),
		id: z.string(),
	}),
	viewId: z.string(),
	rid: z.string().optional(),
	triggerId: z.string(),
});

export type ViewBlockSuggestionUserInteraction = z.infer<typeof ViewBlockSuggestionUserInteractionSchema>;

export const BlockSuggestionUserInteractionSchema = z.union([
	MessageBlockSuggestionUserInteractionSchema,
	ViewBlockSuggestionUserInteractionSchema,
]);

export type BlockSuggestionUserInteraction = z.infer<typeof BlockSuggestionUserInteractionSchema>;

export const BlockSuggestionResponseSchema = z.object({
	options: z.array(OptionSchema).optional(),
	option_groups: z.array(OptionGroupSchema).optional(),
});

export type BlockSuggestionResponse = z.infer<typeof BlockSuggestionResponseSchema>;

export const ViewClosedUserInteractionSchema = z.object({
	type: z.literal('viewClosed'),
	payload: z.object({
		viewId: z.string(),
		view: ViewSchema.extend({
			id: z.string(),
			state: z.record(z.string(), z.record(z.string(), z.unknown())),
		}),
		isCleared: z.boolean().optional(),
	}),
	rid: z.string().optional(),
	triggerId: z.string(),
});

export type ViewClosedUserInteraction = z.infer<typeof ViewClosedUserInteractionSchema>;

export const ViewSubmitUserInteractionSchema = z.object({
	type: z.literal('viewSubmit'),
	actionId: z.undefined().optional(),
	payload: z.object({
		view: ViewSchema.extend({
			id: z.string(),
			state: z.record(z.string(), z.record(z.string(), z.unknown())),
		}),
	}),
	rid: z.string().optional(),
	triggerId: z.string(),
	viewId: z.string(),
});

export type ViewSubmitUserInteraction = z.infer<typeof ViewSubmitUserInteractionSchema>;

export const MessageBoxActionButtonUserInteractionSchema = z.object({
	type: z.literal('actionButton'),
	actionId: z.string(),
	payload: z.object({
		context: z.literal('messageBoxAction'),
		message: z.string(),
	}),
	mid: z.undefined().optional(),
	tmid: z.string().optional(),
	rid: z.string(),
	triggerId: z.string(),
});

export type MessageBoxActionButtonUserInteraction = z.infer<typeof MessageBoxActionButtonUserInteractionSchema>;

export const UserDropdownActionButtonUserInteractionSchema = z.object({
	type: z.literal('actionButton'),
	actionId: z.string(),
	payload: z.object({
		context: z.literal('userDropdownAction'),
		message: z.undefined().optional(),
	}),
	mid: z.undefined().optional(),
	tmid: z.undefined().optional(),
	rid: z.undefined().optional(),
	triggerId: z.string(),
});

export type UserDropdownActionButtonUserInteraction = z.infer<typeof UserDropdownActionButtonUserInteractionSchema>;

export const MesssageActionButtonUserInteractionSchema = z.object({
	type: z.literal('actionButton'),
	actionId: z.string(),
	payload: z.object({
		context: z.literal('messageAction'),
		message: z.undefined().optional(),
	}),
	mid: z.string(),
	tmid: z.string().optional(),
	rid: z.string(),
	triggerId: z.string(),
});

export type MesssageActionButtonUserInteraction = z.infer<typeof MesssageActionButtonUserInteractionSchema>;

export const RoomActionButtonUserInteractionSchema = z.object({
	type: z.literal('actionButton'),
	actionId: z.string(),
	payload: z.object({
		context: z.literal('roomAction'),
		message: z.undefined().optional(),
	}),
	mid: z.undefined().optional(),
	tmid: z.undefined().optional(),
	rid: z.string(),
	triggerId: z.string(),
});

export type RoomActionButtonUserInteraction = z.infer<typeof RoomActionButtonUserInteractionSchema>;

export const UserInteractionSchema = z.union([
	MessageBlockActionUserInteractionSchema,
	ViewBlockActionUserInteractionSchema,
	MessageBlockSuggestionUserInteractionSchema,
	ViewBlockSuggestionUserInteractionSchema,
	ViewClosedUserInteractionSchema,
	ViewSubmitUserInteractionSchema,
	MessageBoxActionButtonUserInteractionSchema,
	UserDropdownActionButtonUserInteractionSchema,
	MesssageActionButtonUserInteractionSchema,
	RoomActionButtonUserInteractionSchema,
]);

export type UserInteraction = z.infer<typeof UserInteractionSchema>;

export const isMessageBlockActionUserInteraction = (input: unknown): input is MessageBlockActionUserInteraction =>
	MessageBlockActionUserInteractionSchema.safeParse(input).success;
export const isViewBlockActionUserInteraction = (input: unknown): input is ViewBlockActionUserInteraction =>
	ViewBlockActionUserInteractionSchema.safeParse(input).success;
export const isMessageBlockSuggestionUserInteraction = (input: unknown): input is MessageBlockSuggestionUserInteraction =>
	MessageBlockSuggestionUserInteractionSchema.safeParse(input).success;
export const isViewBlockSuggestionUserInteraction = (input: unknown): input is ViewBlockSuggestionUserInteraction =>
	ViewBlockSuggestionUserInteractionSchema.safeParse(input).success;
export const isViewClosedUserInteraction = (input: unknown): input is ViewClosedUserInteraction =>
	ViewClosedUserInteractionSchema.safeParse(input).success;
export const isViewSubmitUserInteraction = (input: unknown): input is ViewSubmitUserInteraction =>
	ViewSubmitUserInteractionSchema.safeParse(input).success;
export const isMessageBoxActionButtonUserInteraction = (input: unknown): input is MessageBoxActionButtonUserInteraction =>
	MessageBoxActionButtonUserInteractionSchema.safeParse(input).success;
export const isUserDropdownActionButtonUserInteraction = (input: unknown): input is UserDropdownActionButtonUserInteraction =>
	UserDropdownActionButtonUserInteractionSchema.safeParse(input).success;
export const isMesssageActionButtonUserInteraction = (input: unknown): input is MesssageActionButtonUserInteraction =>
	MesssageActionButtonUserInteractionSchema.safeParse(input).success;
export const isRoomActionButtonUserInteraction = (input: unknown): input is RoomActionButtonUserInteraction =>
	RoomActionButtonUserInteractionSchema.safeParse(input).success;
