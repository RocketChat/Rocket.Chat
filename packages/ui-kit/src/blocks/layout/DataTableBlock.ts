import * as z from 'zod';

import { ButtonElementSchema } from '../elements/ButtonElement.js';
import { layoutBlockishShape } from '../LayoutBlockish.js';
import { RichTextBlockSchema } from './RichTextBlock.js';
import { RawTextTableCellSchema } from './TableBlock.js';

/** A number the table sorts numerically; `text` is shown in its place when given. */
export const RawNumberTableCellSchema = z
	.object({
		type: z.literal('raw_number'),
		value: z.number(),
		text: z.string().optional(),
	})
	.describe('A number the table sorts numerically; `text` is shown in its place when given.');

export type RawNumberTableCell = z.infer<typeof RawNumberTableCellSchema>;

/** A button in a cell; `fallback` is shown by clients that cannot draw it. */
export const ActionTableCellSchema = z
	.object({
		type: z.literal('action_cell'),
		element: ButtonElementSchema,
		fallback: z.discriminatedUnion('type', [RawTextTableCellSchema, RawNumberTableCellSchema]).optional(),
	})
	.describe('A button in a cell; `fallback` is shown by clients that cannot draw it.');

export type ActionTableCell = z.infer<typeof ActionTableCellSchema>;

/** Formatted content; not allowed in the header row. */
export const RichTextTableCellSchema = RichTextBlockSchema;

export type RichTextTableCell = z.infer<typeof RichTextTableCellSchema>;

export const DataTableCellSchema = z.discriminatedUnion('type', [
	RawTextTableCellSchema,
	RawNumberTableCellSchema,
	RichTextTableCellSchema,
	ActionTableCellSchema,
]);

export type DataTableCell = z.infer<typeof DataTableCellSchema>;

/** A table with pagination, sorting and filtering; the first row is the header, which takes only text and number cells. */
export const DataTableBlockSchema = z
	.object({
		type: z.literal('data_table'),
		caption: z.string(),
		/** From 2 to 201 rows, the header and up to 200 more, each with the same 1 to 20 cells. */
		rows: z
			.array(z.array(DataTableCellSchema).readonly())
			.readonly()
			.describe('From 2 to 201 rows, the header and up to 200 more, each with the same 1 to 20 cells.'),
		/** Rows per page, from 1 to 100; 5 when omitted. */
		page_size: z.number().optional().describe('Rows per page, from 1 to 100; 5 when omitted.'),
		/** The 0-based column that names each row for assistive technology; 0 when omitted. */
		row_header_column_index: z
			.number()
			.optional()
			.describe('The 0-based column that names each row for assistive technology; 0 when omitted.'),
		...layoutBlockishShape,
	})
	.describe('A table with pagination, sorting and filtering; the first row is the header, which takes only text and number cells.');

export type DataTableBlock = z.infer<typeof DataTableBlockSchema>;
