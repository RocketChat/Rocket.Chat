import * as z from 'zod';

import { layoutBlockishShape } from '../LayoutBlockish.js';

/** A labeled slice of a pie; its share is its value over the sum of all values. */
export const PieSegmentSchema = z
	.object({
		/** At most 20 characters. */
		label: z.string().describe('At most 20 characters.'),
		/** Greater than 0. */
		value: z.number().describe('Greater than 0.'),
	})
	.describe('A labeled slice of a pie; its share is its value over the sum of all values.');

export type PieSegment = z.infer<typeof PieSegmentSchema>;

/** One point of a series, on the x-axis category named by `label`. */
export const DataPointSchema = z
	.object({
		/** One of `axis_config.categories`. */
		label: z.string().describe('One of `axis_config.categories`.'),
		/** May be negative. */
		value: z.number().describe('May be negative.'),
	})
	.describe('One point of a series, on the x-axis category named by `label`.');

export type DataPoint = z.infer<typeof DataPointSchema>;

export const DataSeriesSchema = z.object({
	/** Unique in the chart, at most 20 characters. */
	name: z.string().describe('Unique in the chart, at most 20 characters.'),
	/** Exactly one point for each category. */
	data: z.array(DataPointSchema).readonly().describe('Exactly one point for each category.'),
});

export type DataSeries = z.infer<typeof DataSeriesSchema>;

export const AxisConfigSchema = z.object({
	/** From 1 to 20 labels of at most 20 characters; their order is the x-axis order. */
	categories: z.array(z.string()).readonly().describe('From 1 to 20 labels of at most 20 characters; their order is the x-axis order.'),
	/** At most 50 characters. */
	x_label: z.string().optional().describe('At most 50 characters.'),
	/** At most 50 characters. */
	y_label: z.string().optional().describe('At most 50 characters.'),
});

export type AxisConfig = z.infer<typeof AxisConfigSchema>;

export const PieChartSchema = z.object({
	type: z.literal('pie'),
	/** From 1 to 12 segments. */
	segments: z.array(PieSegmentSchema).readonly().describe('From 1 to 12 segments.'),
});

export type PieChart = z.infer<typeof PieChartSchema>;

export const SeriesChartSchema = z.object({
	type: z.enum(['bar', 'area', 'line']),
	/** From 1 to 12 series. Bars are grouped by category; areas are layered in array order, the first at the back. */
	series: z
		.array(DataSeriesSchema)
		.readonly()
		.describe('From 1 to 12 series. Bars are grouped by category; areas are layered in array order, the first at the back.'),
	axis_config: AxisConfigSchema,
});

export type SeriesChart = z.infer<typeof SeriesChartSchema>;

export const DataVisualizationChartSchema = z.discriminatedUnion('type', [PieChartSchema, SeriesChartSchema]);

export type DataVisualizationChart = z.infer<typeof DataVisualizationChartSchema>;

/** A pie, bar, area or line chart under a title. */
export const DataVisualizationBlockSchema = z
	.object({
		type: z.literal('data_visualization'),
		/** At most 50 characters. */
		title: z.string().describe('At most 50 characters.'),
		chart: DataVisualizationChartSchema,
		...layoutBlockishShape,
	})
	.describe('A pie, bar, area or line chart under a title.');

export type DataVisualizationBlock = z.infer<typeof DataVisualizationBlockSchema>;
