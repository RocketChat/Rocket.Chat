import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import surfaceTokens from '@rocket.chat/fuselage-tokens/dist/surface.json';
import type * as UiKit from '@rocket.chat/ui-kit';
import { useMemo, useContext } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { toChartModel, type ChartModel } from '../../utils/dataVisualization';
import { UiKitContext } from '../context';


function PieTable({ model }: { model: Extract<ChartModel, { kind: 'pie' }> }) {
	const { theme } = useContext(UiKitContext);
	const font = fontTokens[theme];
	const total = model.slices.reduce((s, { value }) => s + value, 0);

	return (
		<View style={{ gap: 2 }}>
			{model.slices.map(({ label, value }, i) => {
				const pct = total > 0 ? Math.round((value / total) * 100) : 0;
				return (
					<View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}>
						<View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: segmentColor(i) }} />
						<Text style={{ fontSize: 13, color: font.default, flex: 1 }}>{label}</Text>
						<Text style={{ fontSize: 13, color: font.default, fontVariant: ['tabular-nums'] }}>{value}</Text>
						<Text style={{ fontSize: 12, color: font.hint, width: 40, textAlign: 'right' }}>{pct}%</Text>
					</View>
				);
			})}
		</View>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function SeriesTable({ model }: { model: Extract<ChartModel, { kind: 'series' }> }) {
	const { theme } = useContext(UiKitContext);
	const font = fontTokens[theme];
	const stroke = strokeTokens[theme];
	const surface = surfaceTokens[theme];
	return (
		<ScrollView horizontal style={{ borderWidth: 1, borderColor: stroke.extraLight, borderRadius: 4 }}>
			<View>
				<View style={{ flexDirection: 'row', backgroundColor: surface.tint, borderBottomWidth: 1, borderBottomColor: stroke.extraLight }}>
					<View style={{ minWidth: 80, paddingHorizontal: 8, paddingVertical: 6 }}>
						<Text style={{ fontSize: 12, fontWeight: '700', color: font.default }}>{model.xLabel ?? ''}</Text>
					</View>
					{model.series.map(({ name }, i) => (
						<View key={i} style={{ minWidth: 80, paddingHorizontal: 8, paddingVertical: 6 }}>
							<Text style={{ fontSize: 12, fontWeight: '700', color: font.default }} numberOfLines={1}>
								{name}
							</Text>
						</View>
					))}
				</View>
				{model.categories.map((cat, ri) => (
					<View
						key={ri}
						style={{
							flexDirection: 'row',
							borderBottomWidth: ri < model.categories.length - 1 ? 1 : 0,
							borderBottomColor: stroke.extraLight,
						}}
					>
						<View style={{ minWidth: 80, paddingHorizontal: 8, paddingVertical: 6 }}>
							<Text style={{ fontSize: 13, color: font.default }}>{cat}</Text>
						</View>
						{model.series.map(({ values }, si) => (
							<View key={si} style={{ minWidth: 80, paddingHorizontal: 8, paddingVertical: 6 }}>
								<Text style={{ fontSize: 13, color: font.default, fontVariant: ['tabular-nums'] }}>{values[ri] ?? '—'}</Text>
							</View>
						))}
					</View>
				))}
			</View>
		</ScrollView>
	);
}

const palette = [
	'#156ff5',
	'#2de0a5',
	'#f5455c',
	'#ffd21f',
	'#cbced1',
	'#1d74f5',
	'#10b981',
	'#f59e0b',
	'#8b5cf6',
	'#06b6d4',
	'#ec4899',
	'#14b8a6',
];

function segmentColor(index: number): string {
	return palette[index % palette.length];
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function DataVisualizationBlock({ block }: { block: UiKit.DataVisualizationBlock }) {
	const { theme } = useContext(UiKitContext);
	const font = fontTokens[theme];
	const model = useMemo(() => toChartModel(block.chart), [block.chart]);

	if (!model) return null;

	return (
		<View style={{ gap: 4 }}>
			{block.title ? <Text style={{ fontSize: 14, fontWeight: '600', color: font.default }}>{block.title}</Text> : null}
			<Text style={{ fontSize: 11, color: font.hint }}>{model.kind === 'pie' ? 'Pie chart' : `${model.type} chart`} (table view)</Text>
			{model.kind === 'pie' ? <PieTable model={model} /> : <SeriesTable model={model} />}
		</View>
	);
}
