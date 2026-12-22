import * as z from 'zod';

import { layoutBlockishShape } from '../LayoutBlockish.js';
import { TextObjectSchema } from '../TextObject.js';

/** Text shown as is, with no formatting. */
export const RawTextTableCellSchema = z
	.object({
		type: z.literal('raw_text'),
		text: z.string(),
	})
	.describe('Text shown as is, with no formatting.');

export type RawTextTableCell = z.infer<typeof RawTextTableCellSchema>;

export const TableCellSchema = z.discriminatedUnion('type', [RawTextTableCellSchema, TextObjectSchema]);

export type TableCell = z.infer<typeof TableCellSchema>;

export const TableColumnSettingSchema = z.object({
	align: z.enum(['left', 'center', 'right']).optional(),
	/** Wraps long text instead of truncating it. */
	is_wrapped: z.boolean().optional().describe('Wraps long text instead of truncating it.'),
});

export type TableColumnSetting = z.infer<typeof TableColumnSettingSchema>;

/** Rows of cells shown as a table; the first row is the header. */
export const TableBlockSchema = z
	.object({
		type: z.literal('table'),
		rows: z.array(z.array(TableCellSchema).readonly()).readonly(),
		/** Settings for each column, by position; `null` keeps a column's defaults. */
		column_settings: z
			.array(TableColumnSettingSchema.nullable())
			.readonly()
			.optional()
			.describe("Settings for each column, by position; `null` keeps a column's defaults."),
		...layoutBlockishShape,
	})
	.describe('Rows of cells shown as a table; the first row is the header.');

export type TableBlock = z.infer<typeof TableBlockSchema>;
