import { Button, type ButtonProps } from '@rocket.chat/fuselage';
import surfaceTokens from '@rocket.chat/fuselage-tokens/dist/surface.json';
import * as UiKit from '@rocket.chat/ui-kit';
import { useContext } from 'react';
import { Image } from 'react-native';

import { UiKitContext } from '../context';

const getVariant = (style: UiKit.ButtonElement['style'], secondary: boolean | undefined): ButtonProps['variant'] => {
	if (style === 'primary') return 'primary';
	if (style === 'success' || style === 'warning' || style === 'danger') return secondary ? `secondary-${style}` : style;
	return secondary ? 'secondary' : undefined;
};

// TODO(native-parity): native Button has no pressed feedback, accessibilityLabel, or warning/secondary-success/secondary-warning paints
export function ButtonElement({ block }: { block: UiKit.ButtonElement }) {
	const { onAction } = useContext(UiKitContext);

	return (
		<Button
			size='small'
			variant={getVariant(block.style, block.secondary)}
			onPress={() => onAction({ appId: block.appId, blockId: block.blockId, actionId: block.actionId, value: block.value })}
		>
			{block.text?.text}
		</Button>
	);
}

export const isRemoteImage = (url: unknown): url is string => typeof url === 'string' && /^https:\/\//i.test(url);

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function ImageElement({ block, context }: { block: UiKit.ImageElement; context: UiKit.BlockContext }) {
	const size = (context === UiKit.BlockContext.SECTION && 88) || (context === UiKit.BlockContext.CONTEXT && 20) || undefined;
	if (!size || !isRemoteImage(block.imageUrl)) return null;

	return (
		<Image
			source={{ uri: block.imageUrl }}
			accessibilityLabel={block.altText}
			style={{ width: size, height: size, borderRadius: 4, backgroundColor: surfaceTokens.light.hover }}
		/>
	);
}
