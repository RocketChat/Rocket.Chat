import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import * as UiKit from '@rocket.chat/ui-kit';
import { useContext, useState } from 'react';
import { TextInput, View, Text, type KeyboardTypeOptions } from 'react-native';

import type { NativeSurfaceRenderer } from '../UiKitMessage';
import { UiKitContext } from '../context';
import { renderTextObject } from '../text';

const font = fontTokens.light;
const stroke = strokeTokens.light;

const inputStyle = {
	borderWidth: 1,
	borderColor: stroke.light,
	borderRadius: 4,
	paddingHorizontal: 12,
	paddingVertical: 8,
	fontSize: 14,
	color: font.default,
} as const;

function NativeTextInput({
	block,
	keyboardType,
	multiline,
}: {
	block: { actionId: string; appId?: string; blockId?: string; placeholder?: UiKit.PlainText; initialValue?: string; multiline?: boolean };
	keyboardType?: KeyboardTypeOptions;
	multiline?: boolean;
}) {
	const { onAction } = useContext(UiKitContext);
	const [value, setValue] = useState(block.initialValue ?? '');
	const isMultiline = multiline ?? block.multiline;

	return (
		<TextInput
			style={{ ...inputStyle, minHeight: isMultiline ? 100 : 36 }}
			placeholder={block.placeholder?.text}
			placeholderTextColor={font.hint}
			value={value}
			onChangeText={setValue}
			multiline={isMultiline}
			keyboardType={keyboardType}
			autoCapitalize={keyboardType === 'email-address' ? 'none' : undefined}
			autoCorrect={keyboardType === 'email-address' || keyboardType === 'url' ? false : undefined}
			onBlur={() => onAction({ appId: block.appId, blockId: block.blockId, actionId: block.actionId, value })}
		/>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function PlainTextInputElement({ block }: { block: UiKit.PlainTextInputElement }) {
	return <NativeTextInput block={block} />;
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function NumberInputElement({ block }: { block: UiKit.NumberInputElement }) {
	return <NativeTextInput block={block} keyboardType='numeric' />;
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function EmailTextInputElement({ block }: { block: UiKit.EmailTextInputElement }) {
	return <NativeTextInput block={block} keyboardType='email-address' />;
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function UrlTextInputElement({ block }: { block: UiKit.UrlTextInputElement }) {
	return <NativeTextInput block={block} keyboardType='url' />;
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function RichTextInputElement({ block }: { block: UiKit.RichTextInputElement }) {
	return <NativeTextInput block={block} multiline />;
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function InputBlock({ block, renderer }: { block: UiKit.InputBlock; renderer: NativeSurfaceRenderer }) {
	const element = { ...block.element, appId: block.element.appId ?? block.appId, blockId: block.element.blockId ?? block.blockId };
	const rendered = renderer.renderInputBlockElement(element, 0);

	return (
		<View style={{ gap: 4 }}>
			{block.label && (
				<Text style={{ fontSize: 14, fontWeight: '600', color: font.default }}>
					{renderTextObject(block.label, UiKit.BlockContext.NONE, 0)}
				</Text>
			)}
			{rendered}
			{block.hint && <Text style={{ fontSize: 12, color: font.hint }}>{renderTextObject(block.hint, UiKit.BlockContext.NONE, 0)}</Text>}
		</View>
	);
}
