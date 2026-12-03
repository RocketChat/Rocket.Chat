import { useContext, useState, type ReactElement } from 'react';
import { TextInput, View, Text } from 'react-native';
import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import * as UiKit from '@rocket.chat/ui-kit';

import { UiKitContext } from '../context';
import { renderTextObject } from '../text';
import type { NativeSurfaceRenderer } from '../UiKitMessage';

const font = fontTokens.light;
const stroke = strokeTokens.light;

export function PlainTextInputElement({ block }: { block: UiKit.PlainTextInputElement }) {
	const { onAction } = useContext(UiKitContext);
	const [value, setValue] = useState(block.initialValue ?? '');

	return (
		<TextInput
			style={{ borderWidth: 1, borderColor: stroke.light, borderRadius: 4, paddingHorizontal: 12, paddingVertical: 8, fontSize: 14, color: font.default, minHeight: block.multiline ? 100 : 36 }}
			placeholder={block.placeholder?.text}
			placeholderTextColor={font.hint}
			value={value}
			onChangeText={setValue}
			multiline={block.multiline}
			onBlur={() => onAction({ appId: block.appId, blockId: block.blockId, actionId: block.actionId, value })}
		/>
	);
}

export function InputBlock({ block, renderer }: { block: UiKit.InputBlock; renderer: NativeSurfaceRenderer }) {
	const element = { ...block.element, appId: block.element.appId ?? block.appId, blockId: block.element.blockId ?? block.blockId };
	const rendered = renderer.renderInputBlockElement(element, 0) as ReactElement | null;

	return (
		<View style={{ gap: 4 }}>
			{block.label && <Text style={{ fontSize: 14, fontWeight: '600', color: font.default }}>{renderTextObject(block.label, UiKit.BlockContext.NONE, 0)}</Text>}
			{rendered}
			{block.hint && <Text style={{ fontSize: 12, color: font.hint }}>{renderTextObject(block.hint, UiKit.BlockContext.NONE, 0)}</Text>}
		</View>
	);
}
