import * as z from 'zod';

import { IconButtonElementSchema } from '../elements/IconButtonElement.js';
import { FrameableIconElementSchema } from '../elements/IconElement.js';
import { layoutBlockishShape } from '../LayoutBlockish.js';
import { MarkdownSchema } from '../text/Markdown.js';
import { PlainTextSchema } from '../text/PlainText.js';

const InfoCardRowSchema = z.object({
	background: z.enum(['default', 'secondary']),
	elements: z.array(z.discriminatedUnion('type', [FrameableIconElementSchema, PlainTextSchema, MarkdownSchema])).readonly(),
	action: IconButtonElementSchema.optional(),
});

export const InfoCardBlockSchema = z.object({
	type: z.literal('info_card'),
	rows: z.array(InfoCardRowSchema).readonly(),
	...layoutBlockishShape,
});

export type InfoCardBlock = z.infer<typeof InfoCardBlockSchema>;
