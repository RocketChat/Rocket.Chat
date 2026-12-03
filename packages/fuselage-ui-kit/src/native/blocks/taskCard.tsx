import type { ReactElement } from 'react';
import { Linking, Text, View } from 'react-native';
import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import surfaceTokens from '@rocket.chat/fuselage-tokens/dist/surface.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import * as UiKit from '@rocket.chat/ui-kit';

import type { BlockProps } from './layout';

const font = fontTokens.light;
const surface = surfaceTokens.light;
const stroke = strokeTokens.light;

const statusConfig = {
	pending: { icon: '\u{1F551}', color: font.hint, label: 'Pending' },
	in_progress: { icon: '\u{1F504}', color: '#095AD2', label: 'In progress' },
	complete: { icon: '✅', color: '#148660', label: 'Completed' },
	error: { icon: '❌', color: '#BB3E3E', label: 'Error' },
} as const satisfies Record<UiKit.TaskStatus, { icon: string; color: string; label: string }>;

function plainText(block: UiKit.RichTextBlock | undefined): string {
	if (!block?.elements) return '';
	return block.elements
		.map((section) => {
			if (!('elements' in section) || !Array.isArray(section.elements)) return '';
			return section.elements
				.map((el) => ('text' in el && typeof el.text === 'string' ? el.text : ''))
				.join('');
		})
		.join('\n');
}

export function TaskCardContent({ task }: { task: UiKit.TaskCard }) {
	const status = statusConfig[task.status] ?? statusConfig.pending;
	const sources = task.sources?.filter((s) => UiKit.isSafeUrl(s.url)) ?? [];
	const detailsText = plainText(task.details);
	const outputText = plainText(task.output);

	return (
		<View style={{ padding: 12, gap: 4 }}>
			<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
				<Text style={{ fontSize: 16 }}>{status.icon}</Text>
				{!task.hide_title && task.title ? (
					<Text style={{ flex: 1, fontSize: 14, fontWeight: '700', color: font.default }} numberOfLines={2}>
						{task.title}
					</Text>
				) : (
					<View style={{ flex: 1 }} />
				)}
				<Text style={{ fontSize: 12, color: status.color }}>{status.label}</Text>
			</View>
			{detailsText ? (
				<Text style={{ fontSize: 14, lineHeight: 20, color: font.default }}>{detailsText}</Text>
			) : null}
			{outputText ? (
				<Text style={{ fontSize: 14, lineHeight: 20, color: font.default }}>{outputText}</Text>
			) : null}
			{sources.length > 0 && (
				<View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 4 }}>
					<Text style={{ fontSize: 12, color: font.hint }}>Sources</Text>
					{sources.map((source, i) => (
						<Text
							key={i}
							style={{ fontSize: 12, color: '#095AD2' }}
							onPress={() => Linking.openURL(source.url).catch(() => undefined)}
							accessibilityRole='link'
						>
							{source.text}
						</Text>
					))}
				</View>
			)}
		</View>
	);
}

export function TaskCardBlock({ block }: BlockProps<UiKit.TaskCardBlock>) {
	return (
		<View style={{ borderWidth: 1, borderColor: stroke.extraLight, borderRadius: 8, backgroundColor: surface.tint }}>
			<TaskCardContent task={block} />
		</View>
	);
}
