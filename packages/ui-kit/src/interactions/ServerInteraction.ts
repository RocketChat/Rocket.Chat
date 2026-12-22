import * as z from 'zod';

import { BannerViewSchema } from '../surfaces/banner/BannerView.js';
import { ContextualBarViewSchema } from '../surfaces/contextualBar/ContextualBarView.js';
import { ModalViewSchema } from '../surfaces/modal/ModalView.js';

const serverInteractionBase = {
	triggerId: z.string(),
	appId: z.string(),
};

const OpenModalServerInteractionSchema = z.object({
	type: z.literal('modal.open'),
	...serverInteractionBase,
	view: ModalViewSchema,
});

const PushModalServerInteractionSchema = z.object({
	type: z.literal('modal.push'),
	...serverInteractionBase,
	view: ModalViewSchema,
});

const ClearModalsServerInteractionSchema = z.object({
	type: z.literal('modal.clear'),
	...serverInteractionBase,
});

const UpdateModalServerInteractionSchema = z.object({
	type: z.literal('modal.update'),
	...serverInteractionBase,
	view: ModalViewSchema,
});

const CloseModalServerInteractionSchema = z.object({
	type: z.literal('modal.close'),
	...serverInteractionBase,
	viewId: ModalViewSchema.shape.id.optional(),
	view: ModalViewSchema.optional(),
});

const OpenBannerServerInteractionSchema = z.object({
	type: z.literal('banner.open'),
	...serverInteractionBase,
	...BannerViewSchema.shape,
});

const UpdateBannerServerInteractionSchema = z.object({
	type: z.literal('banner.update'),
	...serverInteractionBase,
	view: BannerViewSchema,
});

const CloseBannerServerInteractionSchema = z.object({
	type: z.literal('banner.close'),
	...serverInteractionBase,
	viewId: BannerViewSchema.shape.viewId,
});

const OpenContextualBarServerInteractionSchema = z.object({
	type: z.literal('contextual_bar.open'),
	...serverInteractionBase,
	view: ContextualBarViewSchema,
});

const UpdateContextualBarServerInteractionSchema = z.object({
	type: z.literal('contextual_bar.update'),
	...serverInteractionBase,
	view: ContextualBarViewSchema,
});

const CloseContextualBarServerInteractionSchema = z.object({
	type: z.literal('contextual_bar.close'),
	...serverInteractionBase,
	view: ContextualBarViewSchema,
});

const ReportErrorsServerInteractionSchema = z.object({
	type: z.literal('errors'),
	...serverInteractionBase,
	viewId: z.union([ModalViewSchema.shape.id, BannerViewSchema.shape.viewId, ContextualBarViewSchema.shape.id]),
	errors: z.array(z.record(z.string(), z.string())),
});

const ComposerInsertServerInteractionSchema = z.object({
	type: z.literal('composer.insert'),
	...serverInteractionBase,
	rid: z.string(),
	tmid: z.string().optional(),
	text: z.string(),
	mode: z.enum(['replace', 'append']).optional(),
});

const ComposerQuoteServerInteractionSchema = z.object({
	type: z.literal('composer.quote'),
	...serverInteractionBase,
	rid: z.string(),
	tmid: z.string().optional(),
	mid: z.string(),
});

export const ServerInteractionSchema = z.discriminatedUnion('type', [
	OpenModalServerInteractionSchema,
	PushModalServerInteractionSchema,
	ClearModalsServerInteractionSchema,
	UpdateModalServerInteractionSchema,
	CloseModalServerInteractionSchema,
	OpenBannerServerInteractionSchema,
	UpdateBannerServerInteractionSchema,
	CloseBannerServerInteractionSchema,
	OpenContextualBarServerInteractionSchema,
	UpdateContextualBarServerInteractionSchema,
	CloseContextualBarServerInteractionSchema,
	ReportErrorsServerInteractionSchema,
	ComposerInsertServerInteractionSchema,
	ComposerQuoteServerInteractionSchema,
]);

export type ServerInteraction = z.infer<typeof ServerInteractionSchema>;

export const isOpenModalServerInteraction = (input: unknown): input is z.infer<typeof OpenModalServerInteractionSchema> =>
	OpenModalServerInteractionSchema.safeParse(input).success;

export const isPushModalServerInteraction = (input: unknown): input is z.infer<typeof PushModalServerInteractionSchema> =>
	PushModalServerInteractionSchema.safeParse(input).success;

export const isClearModalsServerInteraction = (input: unknown): input is z.infer<typeof ClearModalsServerInteractionSchema> =>
	ClearModalsServerInteractionSchema.safeParse(input).success;

export const isUpdateModalServerInteraction = (input: unknown): input is z.infer<typeof UpdateModalServerInteractionSchema> =>
	UpdateModalServerInteractionSchema.safeParse(input).success;

export const isCloseModalServerInteraction = (input: unknown): input is z.infer<typeof CloseModalServerInteractionSchema> =>
	CloseModalServerInteractionSchema.safeParse(input).success;

export const isOpenBannerServerInteraction = (input: unknown): input is z.infer<typeof OpenBannerServerInteractionSchema> =>
	OpenBannerServerInteractionSchema.safeParse(input).success;

export const isUpdateBannerServerInteraction = (input: unknown): input is z.infer<typeof UpdateBannerServerInteractionSchema> =>
	UpdateBannerServerInteractionSchema.safeParse(input).success;

export const isCloseBannerServerInteraction = (input: unknown): input is z.infer<typeof CloseBannerServerInteractionSchema> =>
	CloseBannerServerInteractionSchema.safeParse(input).success;

export const isOpenContextualBarServerInteraction = (input: unknown): input is z.infer<typeof OpenContextualBarServerInteractionSchema> =>
	OpenContextualBarServerInteractionSchema.safeParse(input).success;

export const isUpdateContextualBarServerInteraction = (
	input: unknown,
): input is z.infer<typeof UpdateContextualBarServerInteractionSchema> =>
	UpdateContextualBarServerInteractionSchema.safeParse(input).success;

export const isCloseContextualBarServerInteraction = (input: unknown): input is z.infer<typeof CloseContextualBarServerInteractionSchema> =>
	CloseContextualBarServerInteractionSchema.safeParse(input).success;

export const isReportErrorsServerInteraction = (input: unknown): input is z.infer<typeof ReportErrorsServerInteractionSchema> =>
	ReportErrorsServerInteractionSchema.safeParse(input).success;

export const isComposerInsertServerInteraction = (input: unknown): input is z.infer<typeof ComposerInsertServerInteractionSchema> =>
	ComposerInsertServerInteractionSchema.safeParse(input).success;

export const isComposerQuoteServerInteraction = (input: unknown): input is z.infer<typeof ComposerQuoteServerInteractionSchema> =>
	ComposerQuoteServerInteractionSchema.safeParse(input).success;

export const isServerInteraction = (input: unknown): input is ServerInteraction =>
	isOpenModalServerInteraction(input) ||
	isPushModalServerInteraction(input) ||
	isClearModalsServerInteraction(input) ||
	isUpdateModalServerInteraction(input) ||
	isCloseModalServerInteraction(input) ||
	isOpenBannerServerInteraction(input) ||
	isUpdateBannerServerInteraction(input) ||
	isCloseBannerServerInteraction(input) ||
	isOpenContextualBarServerInteraction(input) ||
	isUpdateContextualBarServerInteraction(input) ||
	isCloseContextualBarServerInteraction(input) ||
	isReportErrorsServerInteraction(input) ||
	isComposerInsertServerInteraction(input) ||
	isComposerQuoteServerInteraction(input);
