import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import type * as UiKit from '@rocket.chat/ui-kit';
import { useContext, useState } from 'react';
import { Pressable, Text } from 'react-native';

import { UiKitContext } from '../context';

function fireAction(onAction: (a: any) => void, block: { appId?: string; blockId?: string; actionId: string }, value: string | number) {
	onAction({ appId: block.appId, blockId: block.blockId, actionId: block.actionId, value });
}

function DateChip({ value, placeholder, icon, onPress }: { value?: string; placeholder?: string; icon: string; onPress: () => void }) {
	const { theme } = useContext(UiKitContext);
	const font = fontTokens[theme];
	const stroke = strokeTokens[theme];
	return (
		<Pressable
			onPress={onPress}
			style={{
				borderWidth: 1,
				borderColor: stroke.light,
				borderRadius: 4,
				paddingHorizontal: 12,
				paddingVertical: 8,
				flexDirection: 'row',
				alignItems: 'center',
				gap: 8,
				minHeight: 36,
			}}
		>
			<Text style={{ fontSize: 14 }}>{icon}</Text>
			<Text style={{ fontSize: 14, color: value ? font.default : font.hint, flex: 1 }}>{value ?? placeholder ?? 'Select…'}</Text>
		</Pressable>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function DatePickerElement({ block }: { block: UiKit.DatePickerElement }) {
	const { onAction } = useContext(UiKitContext);
	const [value, setValue] = useState(block.initialDate ?? '');

	return (
		<DateChip
			value={value || undefined}
			placeholder={block.placeholder?.text}
			icon='📅'
			onPress={() => {
				const today = new Date().toISOString().slice(0, 10);
				setValue(today);
				fireAction(onAction, block, today);
			}}
		/>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function DateTimePickerElement({ block }: { block: UiKit.DateTimePickerElement }) {
	const { onAction } = useContext(UiKitContext);
	const [seconds, setSeconds] = useState(block.initial_date_time);

	const display = seconds !== undefined ? new Date(seconds * 1000).toLocaleString() : undefined;

	return (
		<DateChip
			value={display}
			placeholder={block.placeholder?.text}
			icon='📅'
			onPress={() => {
				const now = Math.floor(Date.now() / 1000);
				setSeconds(now);
				fireAction(onAction, block, now);
			}}
		/>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function TimePickerElement({ block }: { block: UiKit.TimePickerElement }) {
	const { onAction } = useContext(UiKitContext);
	const [value, setValue] = useState(block.initialTime ?? '');

	return (
		<DateChip
			value={value || undefined}
			placeholder={block.placeholder?.text}
			icon='🕐'
			onPress={() => {
				const now = new Date();
				const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
				setValue(time);
				fireAction(onAction, block, time);
			}}
		/>
	);
}
