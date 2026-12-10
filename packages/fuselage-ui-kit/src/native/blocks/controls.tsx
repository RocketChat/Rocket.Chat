import { CheckBox, Icon, ToggleSwitch } from '@rocket.chat/fuselage';
import colorTokens from '@rocket.chat/fuselage-tokens/dist/colors.json';
import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import surfaceTokens from '@rocket.chat/fuselage-tokens/dist/surface.json';
import * as UiKit from '@rocket.chat/ui-kit';
import { useContext, useState } from 'react';
import { ActionSheetIOS, Alert, Platform, Pressable, Text, View } from 'react-native';

import { UiKitContext } from '../context';
import { renderTextObject } from '../text';


function fireAction(onAction: (a: any) => void, block: { appId?: string; blockId?: string; actionId: string }, value: string | string[]) {
	onAction({ appId: block.appId, blockId: block.blockId, actionId: block.actionId, value });
}

export function ToggleSwitchElement({ block }: { block: UiKit.ToggleSwitchElement }) {
	const { theme } = useContext(UiKitContext);
	const font = fontTokens[theme];
	const { onAction } = useContext(UiKitContext);
	const [selected, setSelected] = useState<string[]>(block.initialOptions?.map((o) => o.value) ?? []);

	return (
		<View style={{ gap: 8 }}>
			{block.options.map((option) => {
				const checked = selected.includes(option.value);
				return (
					<View key={option.value} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}>
						<ToggleSwitch
							checked={checked}
							onChange={() => {
								const next = checked ? selected.filter((v) => v !== option.value) : [...selected, option.value];
								setSelected(next);
								fireAction(onAction, block, next);
							}}
						/>
						<Text style={{ fontSize: 14, color: font.default, flex: 1 }}>{option.text.text}</Text>
					</View>
				);
			})}
		</View>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function CheckboxElement({ block }: { block: UiKit.CheckboxElement }) {
	const { theme } = useContext(UiKitContext);
	const font = fontTokens[theme];
	const { onAction } = useContext(UiKitContext);
	const [selected, setSelected] = useState<string[]>(block.initialOptions?.map((o) => o.value) ?? []);

	return (
		<View style={{ gap: 8 }}>
			{block.options.map((option) => {
				const checked = selected.includes(option.value);
				return (
					<View key={option.value} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}>
						<CheckBox
							checked={checked}
							onChange={() => {
								const next = checked ? selected.filter((v) => v !== option.value) : [...selected, option.value];
								setSelected(next);
								fireAction(onAction, block, next);
							}}
						/>
						<Text style={{ fontSize: 14, color: font.default, flex: 1 }}>{option.text.text}</Text>
					</View>
				);
			})}
		</View>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function RadioButtonElement({ block }: { block: UiKit.RadioButtonElement }) {
	const { theme } = useContext(UiKitContext);
	const font = fontTokens[theme];
	const { onAction } = useContext(UiKitContext);
	const [selected, setSelected] = useState(block.initialOption?.value ?? '');

	return (
		<View style={{ gap: 8 }}>
			{block.options.map((option) => {
				const checked = selected === option.value;
				return (
					<Pressable
						key={option.value}
						onPress={() => {
							setSelected(option.value);
							fireAction(onAction, block, option.value);
						}}
						style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}
					>
						<View
							style={{
								width: 20,
								height: 20,
								borderRadius: 10,
								borderWidth: 2,
								borderColor: checked ? colorTokens.b500 : colorTokens.n600,
								alignItems: 'center',
								justifyContent: 'center',
							}}
						>
							{checked && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colorTokens.b500 }} />}
						</View>
						<Text style={{ fontSize: 14, color: font.default, flex: 1 }}>{option.text.text}</Text>
					</Pressable>
				);
			})}
		</View>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function LinearScaleElement({ block }: { block: UiKit.LinearScaleElement }) {
	const { theme } = useContext(UiKitContext);
	const font = fontTokens[theme];
	const { onAction } = useContext(UiKitContext);
	const { minValue = 0, maxValue = 10 } = block;
	const [selected, setSelected] = useState(block.initialValue != null ? String(block.initialValue) : '');

	const count = Math.min(Math.max(maxValue - minValue + 1, 1), 100);
	const points = Array.from({ length: count }, (_, i) => String(minValue + i));

	return (
		<View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
			{block.preLabel && (
				<Text style={{ fontSize: 12, color: font.hint }}>{renderTextObject(block.preLabel, UiKit.BlockContext.NONE, 0)}</Text>
			)}
			<View style={{ flexDirection: 'row', gap: 2, flexWrap: 'wrap' }}>
				{points.map((point) => (
					<Pressable
						key={point}
						onPress={() => {
							setSelected(point);
							fireAction(onAction, block, point);
						}}
						style={{
							minWidth: 32,
							height: 32,
							borderRadius: 4,
							alignItems: 'center',
							justifyContent: 'center',
							backgroundColor: point === selected ? colorTokens.b500 : surfaceTokens[theme].neutral,
						}}
					>
						<Text style={{ fontSize: 12, fontWeight: '600', color: point === selected ? '#fff' : font.default }}>{point}</Text>
					</Pressable>
				))}
			</View>
			{block.postLabel && (
				<Text style={{ fontSize: 12, color: font.hint }}>{renderTextObject(block.postLabel, UiKit.BlockContext.NONE, 0)}</Text>
			)}
		</View>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function OverflowElement({ block }: { block: UiKit.OverflowElement }) {
	const { onAction } = useContext(UiKitContext);

	const showMenu = () => {
		const labels = block.options.map((o) => o.text.text);
		if (Platform.OS === 'ios') {
			// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unavailable in web workspace
			ActionSheetIOS.showActionSheetWithOptions({ options: [...labels, 'Cancel'], cancelButtonIndex: labels.length }, (index) => {
				if (index < block.options.length) {
					fireAction(onAction, block, block.options[index].value);
				}
			});
		} else {
			// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unavailable in web workspace
			Alert.alert('Options', undefined, [
				...block.options.map((o) => ({ text: o.text.text, onPress: () => fireAction(onAction, block, o.value) })),
				{ text: 'Cancel', style: 'cancel' as const },
			]);
		}
	};

	return (
		<Pressable onPress={showMenu} accessibilityRole='button' accessibilityLabel='More options' style={{ padding: 4 }}>
			<Icon name='kebab' size='x20' color='hint' />
		</Pressable>
	);
}
