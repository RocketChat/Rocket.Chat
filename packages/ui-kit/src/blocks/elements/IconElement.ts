import * as z from 'zod';

const AvailableIconsSchema = z.enum([
	'phone',
	'phone-off',
	'phone-issue',
	'clock',
	'arrow-forward',
	'info',
	'phone-question-mark',
	'copy',
	'flag',
	'trash',
	'edit',
	'link',
	'check',
	'cross',
	'star',
	'pin',
	'share',
	'download',
	'eye',
	'bell',
	'kebab',
]);

export const IconElementSchema = z.object({
	type: z.literal('icon'),
	icon: AvailableIconsSchema,
	variant: z.enum(['default', 'danger', 'secondary', 'warning']),
});

export type IconElement = z.infer<typeof IconElementSchema>;

export const FrameableIconElementSchema = z.object({
	...IconElementSchema.shape,
	framed: z.boolean().optional(),
});

export type FrameableIconElement = z.infer<typeof FrameableIconElementSchema>;
