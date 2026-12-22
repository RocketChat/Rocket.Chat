import * as z from 'zod';

import { layoutBlockishShape } from '../LayoutBlockish.js';

/** A labeled slice of a pie; its share is its value over the sum of all values. */
export const PieSegmentSchema = z.object({
	/** At most 20 characters. */
	label: z.string(),
	/** Greater than 0. */
	value: z.number(),
});

export type PieSegment = z.infer<typeof PieSegmentSchema>;

/** One point of a series, on the x-axis category named by `label`. */
export const DataPointSchema = z.object({
	/** One of `axis_config.categories`. */
	label: z.string(),
	/** May be negative. */
	value: z.number(),
});

export type DataPoint = z.infer<typeof DataPointSchema>;

export const DataSeriesSchema = z.object({
	/** Unique in the chart, at most 20 characters. */
	name: z.string(),
	/** Exactly one point for each category. */
	data: z.array(DataPointSchema).readonly(),
});

export type DataSeries = z.infer<typeof DataSeriesSchema>;

export const AxisConfigSchema = z.object({
	/** From 1 to 20 labels of at most 20 characters; their order is the x-axis order. */
	categories: z.array(z.string()).readonly(),
	/** At most 50 characters. */
	x_label: z.string().optional(),
	/** At most 50 characters. */
	y_label: z.string().optional(),
});

export type AxisConfig = z.infer<typeof AxisConfigSchema>;

export const PieChartSchema = z.object({
	type: z.literal('pie'),
	/** From 1 to 12 segments. */
	segments: z.array(PieSegmentSchema).readonly(),
});

export type PieChart = z.infer<typeof PieChartSchema>;

export const SeriesChartSchema = z.object({
	type: z.enum(['bar', 'area', 'line']),
	/** From 1 to 12 series. Bars are grouped by category; areas are layered in array order, the first at the back. */
	series: z.array(DataSeriesSchema).readonly(),
	axis_config: AxisConfigSchema,
});

export type SeriesChart = z.infer<typeof SeriesChartSchema>;

export const DataVisualizationChartSchema = z.discriminatedUnion('type', [PieChartSchema, SeriesChartSchema]);

export type DataVisualizationChart = z.infer<typeof DataVisualizationChartSchema>;

/** A pie, bar, area or line chart under a title. */
export const DataVisualizationBlockSchema = z.object({
	type: z.literal('data_visualization'),
	/** At most 50 characters. */
	title: z.string(),
	chart: DataVisualizationChartSchema,
	...layoutBlockishShape,
});

export type DataVisualizationBlock = z.infer<typeof DataVisualizationBlockSchema>;
