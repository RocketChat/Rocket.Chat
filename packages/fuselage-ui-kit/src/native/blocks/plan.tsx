import { Text, View } from 'react-native';
import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import surfaceTokens from '@rocket.chat/fuselage-tokens/dist/surface.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import type * as UiKit from '@rocket.chat/ui-kit';

import { TaskCardContent } from './taskCard';
import type { BlockProps } from './layout';

const font = fontTokens.light;
const surface = surfaceTokens.light;
const stroke = strokeTokens.light;

export function PlanBlock({ block }: BlockProps<UiKit.PlanBlock>) {
	return (
		<View style={{ borderWidth: 1, borderColor: stroke.extraLight, borderRadius: 8, backgroundColor: surface.tint }}>
			<Text style={{ fontSize: 14, fontWeight: '600', color: font.default, padding: 12 }}>{block.title}</Text>
			{block.tasks.map((task, index) => (
				<View key={task.task_id} style={index > 0 ? { borderTopWidth: 1, borderTopColor: stroke.extraLight } : undefined}>
					<TaskCardContent task={task} />
				</View>
			))}
		</View>
	);
}
