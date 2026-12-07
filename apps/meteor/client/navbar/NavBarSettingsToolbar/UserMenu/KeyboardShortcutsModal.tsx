import { Box, Divider } from '@rocket.chat/fuselage';
import { GenericModal, useRegisteredShortcuts } from '@rocket.chat/ui-client';
import type { ShortcutEntry } from '@rocket.chat/ui-client';
import { Fragment, memo, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

type KeyCombo = {
	mac: readonly string[];
	other: readonly string[];
};

type ShortcutDefinition = {
	descriptionKey: string;
	combos: readonly KeyCombo[];
};

const parseTinykeysCombo = (key: string): KeyCombo => {
	const parts = key.split('+').map((part) => {
		switch (part) {
			case '$mod':
				return { mac: 'Command', other: 'Control' };
			case 'Shift':
				return { mac: 'Shift', other: 'Shift' };
			case 'Control':
				return { mac: 'Control', other: 'Control' };
			case 'Alt':
				return { mac: 'Option', other: 'Alt' };
			case 'Meta':
				return { mac: 'Command', other: 'Meta' };
			default:
				return { mac: part, other: part };
		}
	});

	return {
		mac: parts.map((p) => p.mac),
		other: parts.map((p) => p.other),
	};
};

const groupRegisteredShortcuts = (entries: ShortcutEntry[]): ShortcutDefinition[] => {
	const grouped = new Map<string, ShortcutDefinition>();

	for (const entry of entries) {
		if (!entry.descriptionKey) {
			continue;
		}

		const existing = grouped.get(entry.descriptionKey);
		const combo = parseTinykeysCombo(entry.key);

		if (existing) {
			existing.combos = [...existing.combos, combo];
		} else {
			grouped.set(entry.descriptionKey, {
				descriptionKey: entry.descriptionKey,
				combos: [combo],
			});
		}
	}

	return Array.from(grouped.values());
};

// Shortcuts handled by React onKeyDown handlers in the composer, not registered in the ShortcutRegistry.
const COMPOSER_SHORTCUTS: readonly ShortcutDefinition[] = [
	{
		descriptionKey: 'Keyboard_Shortcuts_Edit_Previous_Message',
		combos: [{ mac: ['ArrowUp'], other: ['ArrowUp'] }],
	},
	{
		descriptionKey: 'Keyboard_Shortcuts_Move_To_Beginning_Of_Message',
		combos: [
			{ mac: ['Command', 'ArrowLeft'], other: ['Alt', 'ArrowLeft'] },
			{ mac: ['Command', 'ArrowUp'], other: ['Alt', 'ArrowUp'] },
		],
	},
	{
		descriptionKey: 'Keyboard_Shortcuts_Move_To_End_Of_Message',
		combos: [
			{ mac: ['Command', 'ArrowRight'], other: ['Alt', 'ArrowRight'] },
			{ mac: ['Command', 'ArrowDown'], other: ['Alt', 'ArrowDown'] },
		],
	},
	{
		descriptionKey: 'Keyboard_Shortcuts_New_Line_In_Message',
		combos: [{ mac: ['Shift', 'Enter'], other: ['Shift', 'Enter'] }],
	},
];

const KEY_LABEL_TRANSLATIONS: Record<string, string> = {
	Command: 'Keyboard_Shortcut_Key_Command',
	Control: 'Keyboard_Shortcut_Key_Control',
	Option: 'Keyboard_Shortcut_Key_Option',
	Alt: 'Keyboard_Shortcut_Key_Alt',
	Shift: 'Keyboard_Shortcut_Key_Shift',
	Enter: 'Keyboard_Shortcut_Key_Enter',
	Escape: 'Keyboard_Shortcut_Key_Escape',
	ArrowUp: 'Keyboard_Shortcut_Key_ArrowUp',
	ArrowDown: 'Keyboard_Shortcut_Key_ArrowDown',
	ArrowLeft: 'Keyboard_Shortcut_Key_ArrowLeft',
	ArrowRight: 'Keyboard_Shortcut_Key_ArrowRight',
};

const isMacPlatform = (): boolean =>
	typeof navigator !== 'undefined' && typeof navigator.platform === 'string' && navigator.platform.toLowerCase().includes('mac');

export type KeyboardShortcutsModalProps = {
	onClose: () => void;
};

const KeyboardShortcutsModal = ({ onClose }: KeyboardShortcutsModalProps) => {
	const { t } = useTranslation();
	const isMac = isMacPlatform();
	const { entries, activeScope } = useRegisteredShortcuts();

	const activeEntries = useMemo(() => entries.filter(({ scope }) => scope === activeScope || scope === 'global'), [entries, activeScope]);

	const shortcuts = useMemo(() => [...groupRegisteredShortcuts(activeEntries), ...COMPOSER_SHORTCUTS], [activeEntries]);

	return (
		<GenericModal icon='keyboard' variant='info' title={t('Keyboard_Shortcuts_Title')} cancelText={t('Close')} onCancel={onClose}>
			<Box is='dl' aria-label={t('Keyboard_Shortcuts_Title')} margin={0}>
				{shortcuts.map(({ descriptionKey, combos }) => (
					<Box key={descriptionKey} marginBlockEnd={12}>
						<Box is='dt' fontScale='p2m' fontWeight='700' marginBlockEnd={4}>
							{t(descriptionKey)}
						</Box>
						<Box is='dd' fontScale='p2' margin={0} marginBlockEnd={8}>
							{combos.map((combo, comboIndex) => {
								const keys = isMac ? combo.mac : combo.other;
								return (
									<Fragment key={comboIndex}>
										{comboIndex > 0 && (
											<Box is='span' marginInline={8} color='hint'>
												{t('or')}
											</Box>
										)}
										<Box is='kbd'>
											{keys.map((token, tokenIndex) => (
												<Fragment key={tokenIndex}>
													{tokenIndex > 0 && (
														<Box is='span' marginInline={4} aria-hidden='true'>
															+
														</Box>
													)}
													<Box is='kbd'>{KEY_LABEL_TRANSLATIONS[token] ? t(KEY_LABEL_TRANSLATIONS[token]) : token}</Box>
												</Fragment>
											))}
										</Box>
									</Fragment>
								);
							})}
						</Box>
						<Divider aria-hidden='true' flush />
					</Box>
				))}
			</Box>
		</GenericModal>
	);
};

export default memo(KeyboardShortcutsModal);
