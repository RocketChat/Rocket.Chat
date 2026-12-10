import { useContext } from 'react';
import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import surfaceTokens from '@rocket.chat/fuselage-tokens/dist/surface.json';
import * as UiKit from '@rocket.chat/ui-kit';
import { Linking, Text, View } from 'react-native';

import type { BlockProps } from './layout';
import { RichTextBlock } from './richText';
import { UiKitContext } from '../context';



const dummyRenderer = {} as any;

export function TaskCardContent({ task }: { task: UiKit.TaskCard }) {
	const { theme } = useContext(UiKitContext);
	const font = fontTokens[theme];
	const statusConfig = {
		pending: { icon: '\u{1F551}', color: font.hint, label: 'Pending' },
		in_progress: { icon: '\u{1F504}', color: '#095AD2', label: 'In progress' },
		complete: { icon: '✅', color: '#148660', label: 'Completed' },
		error: { icon: '❌', color: '#BB3E3E', label: 'Error' },
	} as const satisfies Record<UiKit.TaskStatus, { icon: string; color: string; label: string }>;
	const status = statusConfig[task.status] ?? statusConfig.pending;
	const sources = task.sources?.filter((s) => UiKit.isSafeUrl(s.url)) ?? [];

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
			{task.details && <RichTextBlock block={task.details} renderer={dummyRenderer} />}
			{task.output && <RichTextBlock block={task.output} renderer={dummyRenderer} />}
			{sources.length > 0 && (
				<View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 4 }}>
					<Text style={{ fontSize: 12, color: font.hint }}>Sources</Text>
					{sources.map((source, i) => (
						<Text
							key={i}
							style={{ fontSize: 12, color: '#095AD2' }}
							// oxlint-disable-next-line typescript/no-unsafe-return, typescript/no-unsafe-call -- react-native types unavailable in web workspace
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

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function TaskCardBlock({ block }: BlockProps<UiKit.TaskCardBlock>) {
	const { theme } = useContext(UiKitContext);
	const surface = surfaceTokens[theme];
	const stroke = strokeTokens[theme];
	return (
		<View style={{ borderWidth: 1, borderColor: stroke.extraLight, borderRadius: 8, backgroundColor: surface.tint }}>
			<TaskCardContent task={block} />
		</View>
	);
}
