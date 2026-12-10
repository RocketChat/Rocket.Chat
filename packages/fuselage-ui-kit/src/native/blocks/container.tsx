import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import * as UiKit from '@rocket.chat/ui-kit';
import { useMemo, useState, useContext } from 'react';
import { Image, Pressable, Text, View } from 'react-native';

import { isRemoteImage } from './elements';
import type { BlockProps } from './layout';
import { renderNestedBlocks } from '../../utils/renderNestedBlocks';
import { UiKitContext } from '../context';


const maxWidths: Record<string, number | undefined> = { narrow: 280, standard: undefined, wide: 640, full: undefined };

export function ContainerBlock({ block, renderer }: BlockProps<UiKit.ContainerBlock>) {
	const { theme } = useContext(UiKitContext);
	const font = fontTokens[theme];
	const stroke = strokeTokens[theme];
	const collapsible = block.is_collapsible === true;
	const [collapsed, setCollapsed] = useState(collapsible && block.default_collapsed === true);

	const icon = block.icon && typeof block.icon.image_url === 'string' && UiKit.isSafeUrl(block.icon.image_url) ? block.icon : undefined;
	const titleText = block.title && 'text' in block.title ? block.title.text : undefined;
	const subtitleText = block.subtitle && 'text' in block.subtitle ? block.subtitle.text : undefined;

	const children = useMemo(
		() => renderNestedBlocks(renderer, block.child_blocks, UiKit.containerChildBlockTypes, block),
		[renderer, block],
	);

	const maxWidth = maxWidths[block.width ?? 'standard'];

	return (
		<View style={{ borderWidth: 1, borderColor: stroke.extraLight, borderRadius: 12, maxWidth, width: '100%' }}>
			<View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
				{icon && isRemoteImage(icon.image_url) && (
					<Image
						source={{ uri: icon.image_url }}
						accessibilityLabel={icon.alt_text}
						style={{ width: 36, height: 36, borderRadius: 6, flexShrink: 0 }}
					/>
				)}
				<View style={{ flex: 1, minWidth: 0 }}>
					{titleText ? <Text style={{ fontSize: 14, fontWeight: '600', color: font.default }}>{titleText}</Text> : null}
					{subtitleText ? <Text style={{ fontSize: 12, color: font.hint }}>{subtitleText}</Text> : null}
				</View>
				{collapsible && (
					<Pressable
						onPress={() => setCollapsed((v) => !v)}
						accessibilityRole='button'
						accessibilityLabel={collapsed ? 'Expand' : 'Collapse'}
						hitSlop={8}
					>
						<Text style={{ fontSize: 20, color: font.hint }}>{collapsed ? '▼' : '▲'}</Text>
					</Pressable>
				)}
			</View>
			{block.has_header_divider && !collapsible && <View style={{ height: 1, backgroundColor: stroke.extraLight }} />}
			{!(collapsible && collapsed) && <View style={{ gap: 8, padding: 12 }}>{children}</View>}
		</View>
	);
}
