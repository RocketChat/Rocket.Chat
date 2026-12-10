import colorTokens from '@rocket.chat/fuselage-tokens/dist/colors.json';
import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import type * as UiKit from '@rocket.chat/ui-kit';
import { useContext, useState } from 'react';
import { ActionSheetIOS, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';

import { UiKitContext } from '../context';


function fireAction(onAction: (a: any) => void, block: { appId?: string; blockId?: string; actionId: string }, value: string | string[]) {
	onAction({ appId: block.appId, blockId: block.blockId, actionId: block.actionId, value });
}

function PickerChip({ label, placeholder, onPress }: { label?: string; placeholder?: string; onPress: () => void }) {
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
				justifyContent: 'space-between',
				minHeight: 36,
			}}
		>
			<Text style={{ fontSize: 14, color: label ? font.default : font.hint, flex: 1 }} numberOfLines={1}>
				{label ?? placeholder ?? 'Select…'}
			</Text>
			<Text style={{ fontSize: 12, color: font.hint, marginLeft: 4 }}>▾</Text>
		</Pressable>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function OptionModal({
	visible,
	title,
	options,
	selected,
	multi,
	onSelect,
	onDone,
	onClose,
}: {
	visible: boolean;
	title?: string;
	options: UiKit.Option[];
	selected: string[];
	multi?: boolean;
	onSelect: (value: string) => void;
	onDone?: () => void;
	onClose: () => void;
}) {
	const { theme } = useContext(UiKitContext);
	const font = fontTokens[theme];
	const stroke = strokeTokens[theme];
	return (
		<Modal visible={visible} transparent animationType='slide' onRequestClose={onClose}>
			<View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' }}>
				<View style={{ backgroundColor: '#fff', borderTopLeftRadius: 12, borderTopRightRadius: 12, maxHeight: '60%' }}>
					<View
						style={{
							flexDirection: 'row',
							alignItems: 'center',
							justifyContent: 'space-between',
							paddingHorizontal: 16,
							paddingVertical: 12,
							borderBottomWidth: 1,
							borderBottomColor: stroke.extraLight,
						}}
					>
						<Text style={{ fontSize: 16, fontWeight: '600', color: font.default }}>{title ?? 'Select'}</Text>
						<Pressable onPress={multi ? onDone : onClose}>
							<Text style={{ fontSize: 14, fontWeight: '600', color: colorTokens.b500 }}>{multi ? 'Done' : 'Cancel'}</Text>
						</Pressable>
					</View>
					<ScrollView style={{ paddingVertical: 4 }}>
						{options.map((opt) => {
							const isSelected = selected.includes(opt.value);
							return (
								<Pressable
									key={opt.value}
									onPress={() => onSelect(opt.value)}
									style={{ paddingHorizontal: 16, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}
								>
									{multi && (
										<View
											style={{
												width: 20,
												height: 20,
												borderRadius: 4,
												borderWidth: 2,
												borderColor: isSelected ? colorTokens.b500 : colorTokens.n600,
												backgroundColor: isSelected ? colorTokens.b500 : 'transparent',
												alignItems: 'center',
												justifyContent: 'center',
											}}
										>
											{isSelected && <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>✓</Text>}
										</View>
									)}
									<Text style={{ fontSize: 14, color: font.default, flex: 1, fontWeight: isSelected && !multi ? '600' : '400' }}>
										{opt.text.text}
									</Text>
									{isSelected && !multi && <Text style={{ color: colorTokens.b500 }}>✓</Text>}
								</Pressable>
							);
						})}
					</ScrollView>
				</View>
			</View>
		</Modal>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function StaticSelectElement({ block }: { block: UiKit.StaticSelectElement }) {
	const { onAction } = useContext(UiKitContext);
	const [selected, setSelected] = useState(block.initialOption?.value ?? block.initialValue ?? '');
	const [open, setOpen] = useState(false);

	const selectedLabel = block.options.find((o) => o.value === selected)?.text.text;

	const pick = () => {
		if (Platform.OS === 'ios') {
			const labels = block.options.map((o) => o.text.text);
			labels.push('Cancel');
			// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unavailable in web workspace
			ActionSheetIOS.showActionSheetWithOptions(
				{ options: labels, cancelButtonIndex: labels.length - 1, title: block.placeholder?.text },
				(index) => {
					if (index < block.options.length) {
						const { value } = block.options[index];
						setSelected(value);
						fireAction(onAction, block, value);
					}
				},
			);
		} else {
			setOpen(true);
		}
	};

	return (
		<>
			<PickerChip label={selectedLabel} placeholder={block.placeholder?.text} onPress={pick} />
			<OptionModal
				visible={open}
				title={block.placeholder?.text}
				options={block.options}
				selected={selected ? [selected] : []}
				onSelect={(value) => {
					setSelected(value);
					fireAction(onAction, block, value);
					setOpen(false);
				}}
				onClose={() => setOpen(false)}
			/>
		</>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function MultiStaticSelectElement({ block }: { block: UiKit.MultiStaticSelectElement }) {
	const { onAction } = useContext(UiKitContext);
	// oxlint-disable-next-line typescript/no-unsafe-call, typescript/no-unsafe-return -- react-native types unavailable in web workspace
	const [selected, setSelected] = useState<string[]>(block.initialOption?.map((o) => o.value) ?? block.initialValue ?? []);
	const [open, setOpen] = useState(false);

	const label =
		selected.length > 0
			? block.options
					.filter((o) => selected.includes(o.value))
					.map((o) => o.text.text)
					.join(', ')
			: undefined;

	return (
		<>
			<PickerChip label={label} placeholder={block.placeholder?.text} onPress={() => setOpen(true)} />
			<OptionModal
				visible={open}
				title={block.placeholder?.text}
				options={block.options}
				selected={selected}
				multi
				onSelect={(value) => {
					setSelected((prev) => (prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value]));
				}}
				onDone={() => {
					fireAction(onAction, block, selected);
					setOpen(false);
				}}
				onClose={() => setOpen(false)}
			/>
		</>
	);
}
