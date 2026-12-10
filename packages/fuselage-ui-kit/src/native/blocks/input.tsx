import { InputBox } from '@rocket.chat/fuselage';
import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import * as UiKit from '@rocket.chat/ui-kit';
import { useContext, useState } from 'react';
import { View, Text } from 'react-native';

import type { NativeSurfaceRenderer } from '../UiKitMessage';
import { UiKitContext } from '../context';
import { renderTextObject } from '../text';

type InputType = 'text' | 'number' | 'email' | 'url' | 'textarea';

function NativeTextInput({
	block,
	type = 'text',
}: {
	block: {
		actionId: string;
		appId?: string;
		blockId?: string;
		placeholder?: UiKit.PlainText;
		initialValue?: string;
		initial_value?: string;
		multiline?: boolean;
	};
	type?: InputType;
}) {
	const { onAction } = useContext(UiKitContext);
	const [value, setValue] = useState(block.initialValue ?? block.initial_value ?? '');
	const resolvedType = type === 'text' && block.multiline ? 'textarea' : type;

	return (
		<InputBox
			type={resolvedType}
			placeholder={block.placeholder?.text}
			value={value}
			onChangeText={setValue}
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
	return <NativeTextInput block={block} type='number' />;
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function EmailTextInputElement({ block }: { block: UiKit.EmailTextInputElement }) {
	return <NativeTextInput block={block} type='email' />;
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function UrlTextInputElement({ block }: { block: UiKit.UrlTextInputElement }) {
	return <NativeTextInput block={block} type='url' />;
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function RichTextInputElement({ block }: { block: UiKit.RichTextInputElement }) {
	return <NativeTextInput block={block} type='textarea' />;
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function InputBlock({ block, renderer }: { block: UiKit.InputBlock; renderer: NativeSurfaceRenderer }) {
	const { theme } = useContext(UiKitContext);
	const font = fontTokens[theme];
	const element = { ...block.element, appId: block.element.appId ?? block.appId, blockId: block.element.blockId ?? block.blockId };
	const rendered = renderer.renderInputBlockElement(element, 0);

	return (
		<View style={{ gap: 4 }}>
			{block.label && (
				<Text style={{ fontSize: 14, fontWeight: '600', color: font.titlesLabels }}>
					{renderTextObject(block.label, UiKit.BlockContext.NONE, 0)}
				</Text>
			)}
			{rendered}
			{block.hint && <Text style={{ fontSize: 12, color: font.hint }}>{renderTextObject(block.hint, UiKit.BlockContext.NONE, 0)}</Text>}
		</View>
	);
}
