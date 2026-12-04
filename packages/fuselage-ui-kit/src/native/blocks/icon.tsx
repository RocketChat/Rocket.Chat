import { Icon } from '@rocket.chat/fuselage';
import colorTokens from '@rocket.chat/fuselage-tokens/dist/colors.json';
import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import * as UiKit from '@rocket.chat/ui-kit';
import { useContext, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';

import { UiKitContext } from '../context';

const font = fontTokens.light;

const variantColor: Record<string, string> = {
	danger: colorTokens.r500,
	warning: colorTokens.y500,
	success: colorTokens.g500,
	secondary: font.hint,
};

export function IconElement({ block }: { block: UiKit.IconElement }) {
	const color = variantColor[block.variant ?? ''] ?? font.default;

	return <Icon name={block.name as any} size='x20' color={color} />;
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function IconButtonElement({ block }: { block: UiKit.IconButtonElement }) {
	const { onAction } = useContext(UiKitContext);
	const [pressed, setPressed] = useState(false);
	const color = variantColor[block.variant ?? ''] ?? font.default;

	const handlePress = () => {
		if (block.url && UiKit.isSafeUrl(block.url)) {
			// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unavailable in web workspace
			Linking.openURL(block.url).catch(() => undefined);
		} else {
			onAction({ appId: block.appId, blockId: block.blockId, actionId: block.actionId, value: block.value });
		}
	};

	return (
		<Pressable
			onPress={handlePress}
			onPressIn={() => setPressed(true)}
			onPressOut={() => setPressed(false)}
			accessibilityRole='button'
			accessibilityLabel={block.accessibility_label}
			style={{ padding: 6, borderRadius: 4, opacity: pressed ? 0.6 : 1 }}
		>
			<Icon name={block.icon as any} size='x20' color={color} />
		</Pressable>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function FeedbackButtonsElement({ block }: { block: UiKit.FeedbackButtonsElement }) {
	const { onAction } = useContext(UiKitContext);
	const [chosen, setChosen] = useState<'up' | 'down' | null>(null);

	const press = (value: 'up' | 'down') => {
		setChosen(value);
		onAction({ appId: block.appId, blockId: block.blockId, actionId: block.actionId, value });
	};

	return (
		<View style={{ flexDirection: 'row', gap: 8 }}>
			<Pressable
				onPress={() => press('up')}
				style={{
					paddingHorizontal: 12,
					paddingVertical: 6,
					borderRadius: 4,
					borderWidth: 1,
					borderColor: chosen === 'up' ? colorTokens.b500 : colorTokens.n300,
					backgroundColor: chosen === 'up' ? colorTokens.b100 : 'transparent',
				}}
			>
				<Text style={{ fontSize: 16 }}>👍</Text>
			</Pressable>
			<Pressable
				onPress={() => press('down')}
				style={{
					paddingHorizontal: 12,
					paddingVertical: 6,
					borderRadius: 4,
					borderWidth: 1,
					borderColor: chosen === 'down' ? colorTokens.r500 : colorTokens.n300,
					backgroundColor: chosen === 'down' ? colorTokens.r100 : 'transparent',
				}}
			>
				<Text style={{ fontSize: 16 }}>👎</Text>
			</Pressable>
		</View>
	);
}
