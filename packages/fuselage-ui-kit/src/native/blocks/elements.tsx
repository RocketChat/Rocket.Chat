import buttonTokens from '@rocket.chat/fuselage-tokens/dist/button.json';
import surfaceTokens from '@rocket.chat/fuselage-tokens/dist/surface.json';
import * as UiKit from '@rocket.chat/ui-kit';
import { useContext } from 'react';
import { Image, Linking, Pressable, StyleSheet, Text } from 'react-native';

import { useConfirmThen } from '../confirm';
import { UiKitContext } from '../context';

type ButtonVariant =
	| 'primary'
	| 'secondary'
	| 'danger'
	| 'warning'
	| 'success'
	| 'secondary-danger'
	| 'secondary-success'
	| 'secondary-warning';

const getVariant = (style: UiKit.ButtonElement['style'], secondary: boolean | undefined): ButtonVariant => {
	if (style === 'primary') return 'primary';
	if (style === 'danger') return secondary ? 'secondary-danger' : 'danger';
	if (style === 'success') return secondary ? 'secondary-success' : 'success';
	if (style === 'warning') return secondary ? 'secondary-warning' : 'warning';
	return secondary ? 'secondary' : 'secondary';
};

// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types not in this package's tsconfig
const styles = StyleSheet.create({
	button: {
		alignSelf: 'flex-start',
		minWidth: 56,
		height: 28,
		paddingHorizontal: 6,
		paddingVertical: 4,
		borderRadius: 4,
		borderWidth: 1,
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'center',
	},
	label: {
		fontSize: 14,
		lineHeight: 20,
		fontWeight: '500',
		textAlign: 'center',
	},
});

export function ButtonElement({ block }: { block: UiKit.ButtonElement }) {
	const { onAction, theme } = useContext(UiKitContext);
	const confirmThen = useConfirmThen(JSON.stringify([block.actionId, block.blockId]));
	const colors = buttonTokens[theme];
	const variantStyles: Record<ButtonVariant, { backgroundColor: string; color: string; borderColor: string }> = {
		'primary': {
			backgroundColor: colors.backgroundPrimaryDefault,
			color: colors.fontOnPrimary,
			borderColor: colors.backgroundPrimaryDefault,
		},
		'secondary': {
			backgroundColor: colors.backgroundSecondaryDefault,
			color: colors.fontOnSecondary,
			borderColor: colors.backgroundSecondaryDefault,
		},
		'danger': { backgroundColor: colors.backgroundDangerDefault, color: colors.fontOnPrimary, borderColor: colors.backgroundDangerDefault },
		'warning': {
			backgroundColor: colors.backgroundSecondaryDefault,
			color: colors.fontOnSecondary,
			borderColor: colors.backgroundSecondaryDefault,
		},
		'success': {
			backgroundColor: colors.backgroundSecondaryDefault,
			color: colors.fontOnSecondary,
			borderColor: colors.backgroundSecondaryDefault,
		},
		'secondary-danger': {
			backgroundColor: colors.backgroundSecondaryDangerDefault,
			color: colors.fontOnSecondaryDanger,
			borderColor: colors.backgroundSecondaryDangerDefault,
		},
		'secondary-success': {
			backgroundColor: colors.backgroundSecondaryDefault,
			color: colors.fontOnSecondary,
			borderColor: colors.backgroundSecondaryDefault,
		},
		'secondary-warning': {
			backgroundColor: colors.backgroundSecondaryDefault,
			color: colors.fontOnSecondary,
			borderColor: colors.backgroundSecondaryDefault,
		},
	};
	const variant = getVariant(block.style, block.secondary);
	const paint = variantStyles[variant];

	return (
		<Pressable
			style={[styles.button, { backgroundColor: paint.backgroundColor, borderColor: paint.borderColor }]}
			onPress={() =>
				confirmThen(block.confirm, () => {
					if (block.url && UiKit.isSafeUrl(block.url)) {
						// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unresolved in the lint environment
						Linking.openURL(block.url).catch(() => undefined);
					}
					onAction({ appId: block.appId, blockId: block.blockId, actionId: block.actionId, value: block.value });
				})
			}
		>
			<Text style={[styles.label, { color: paint.color }]}>{block.text?.text}</Text>
		</Pressable>
	);
}

export const isRemoteImage = (url: unknown): url is string => typeof url === 'string' && /^https:\/\//i.test(url);

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function ImageElement({ block, context }: { block: UiKit.ImageElement; context: UiKit.BlockContext }) {
	const { theme } = useContext(UiKitContext);
	const size = (context === UiKit.BlockContext.SECTION && 88) || (context === UiKit.BlockContext.CONTEXT && 20) || undefined;
	if (!size || !isRemoteImage(block.imageUrl)) return null;

	return (
		<Image
			source={{ uri: block.imageUrl }}
			accessibilityLabel={block.altText}
			style={{ width: size, height: size, borderRadius: 4, backgroundColor: surfaceTokens[theme].hover }}
		/>
	);
}
