import { useContext, useState } from 'react';
import { Image, Pressable, Text } from 'react-native';
import buttonTokens from '@rocket.chat/fuselage-tokens/dist/button.json';
import colorTokens from '@rocket.chat/fuselage-tokens/dist/colors.json';
import surfaceTokens from '@rocket.chat/fuselage-tokens/dist/surface.json';
import * as UiKit from '@rocket.chat/ui-kit';

import { UiKitContext } from '../context';

const btn = buttonTokens.light;
const palette = {
	primary: { bg: btn.backgroundPrimaryDefault, fg: btn.fontOnPrimary, border: btn.backgroundPrimaryDefault },
	secondary: { bg: btn.backgroundSecondaryDefault, fg: btn.fontOnSecondary, border: btn.backgroundSecondaryDefault },
	danger: { bg: btn.backgroundDangerDefault, fg: btn.fontOnDanger, border: btn.backgroundDangerDefault },
	warning: { bg: colorTokens.y500, fg: colorTokens.n800, border: colorTokens.y500 },
	success: { bg: btn.backgroundSuccessDefault, fg: btn.fontOnSuccess, border: btn.backgroundSuccessDefault },
} as const;

const outlined = { secondary: colorTokens.n800, danger: colorTokens.r700, warning: colorTokens.y900, success: colorTokens.g900 } as const;

const lookOf = (style: UiKit.ButtonElement['style'], secondary: boolean | undefined) => {
	const kind = style && style in palette ? style : 'secondary';
	if (secondary && kind !== 'primary') return { bg: 'transparent', fg: outlined[kind], border: outlined[kind] };
	return palette[kind];
};

export function ButtonElement({ block }: { block: UiKit.ButtonElement }) {
	const { onAction } = useContext(UiKitContext);
	const [pressed, setPressed] = useState(false);
	const look = lookOf(block.style, block.secondary);

	return (
		<Pressable
			accessibilityRole='button'
			accessibilityLabel={block.accessibility_label ?? block.text?.text}
			onPress={() => onAction({ appId: block.appId, blockId: block.blockId, actionId: block.actionId, value: block.value })}
			onPressIn={() => setPressed(true)}
			onPressOut={() => setPressed(false)}
			style={{ backgroundColor: look.bg, borderColor: look.border, borderWidth: 1, borderRadius: 4, paddingHorizontal: 12, paddingVertical: 6, opacity: pressed ? 0.7 : 1, alignItems: 'center', justifyContent: 'center' }}
		>
			<Text style={{ color: look.fg, fontSize: 14, lineHeight: 20, fontWeight: '600' }}>{block.text?.text}</Text>
		</Pressable>
	);
}

export const isRemoteImage = (url: unknown): url is string => typeof url === 'string' && /^https:\/\//i.test(url);

export function ImageElement({ block, context }: { block: UiKit.ImageElement; context: UiKit.BlockContext }) {
	const size = (context === UiKit.BlockContext.SECTION && 88) || (context === UiKit.BlockContext.CONTEXT && 20) || undefined;
	if (!size || !isRemoteImage(block.imageUrl)) return null;

	return <Image source={{ uri: block.imageUrl }} accessibilityLabel={block.altText} style={{ width: size, height: size, borderRadius: 4, backgroundColor: surfaceTokens.light.hover }} />;
}
