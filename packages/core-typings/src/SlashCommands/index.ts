import * as z from 'zod';

import type { IMessage } from '../IMessage/index.js';
import type { RequiredField } from '../utils.js';

export type SlashCommandCallbackParams<T> = {
	command: T;
	params: string;
	message: RequiredField<Partial<IMessage>, 'rid' | '_id'>;
	userId: string;
	triggerId?: string;
};

type SlashCommandCallback<T extends string = string> = (params: SlashCommandCallbackParams<T>) => Promise<unknown> | unknown;

export type SlashCommandPreviewItem = {
	id: string;
	type: 'image' | 'video' | 'audio' | 'text' | 'other';
	value: string;
};

export type SlashCommandPreviews = {
	i18nTitle: string;
	items: SlashCommandPreviewItem[];
};

type SlashCommandPreviewer = (
	command: string,
	params: string,
	message: RequiredField<Partial<IMessage>, 'rid'>,
	userId: string,
) => Promise<SlashCommandPreviews | undefined>;

type SlashCommandPreviewCallback = (
	command: string,
	params: string,
	message: RequiredField<Partial<IMessage>, 'rid'>,
	preview: SlashCommandPreviewItem,
	userId: string,
	triggerId?: string,
) => void;

export type SlashCommandOptions = {
	params?: string;
	description?: string;
	permission?: string | string[];
	clientOnly?: boolean;
};

export const SlashCommandSchema = z.object({
	command: z.string(),
	callback: z.custom<SlashCommandCallback>((value) => typeof value === 'function').optional(),
	params: z.string().optional(),
	description: z.string().optional(),
	permission: z.union([z.string(), z.array(z.string())]).optional(),
	clientOnly: z.boolean().optional(),
	result: z
		.custom<(err: unknown, result: unknown, data: { cmd: string; params: string; msg: IMessage; userId?: string }) => void>(
			(value) => typeof value === 'function',
		)
		.optional(),
	providesPreview: z.boolean(),
	previewer: z.custom<SlashCommandPreviewer>((value) => typeof value === 'function').optional(),
	previewCallback: z.custom<SlashCommandPreviewCallback>((value) => typeof value === 'function').optional(),
	appId: z.string().optional(),
});

export type SlashCommand<T extends string = string> = {
	command: string;
	callback?: SlashCommandCallback<T>;
	params: SlashCommandOptions['params'];
	description: SlashCommandOptions['description'];
	permission: SlashCommandOptions['permission'];
	clientOnly?: SlashCommandOptions['clientOnly'];
	result?: (err: unknown, result: unknown, data: { cmd: string; params: string; msg: IMessage; userId?: string }) => void;
	providesPreview: boolean;
	previewer?: SlashCommandPreviewer;
	previewCallback?: SlashCommandPreviewCallback;
	appId?: string;
};
