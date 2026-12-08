import { Stack } from '@rocket.chat/fuselage';

import EffectGrid from './EffectGrid.js';
import { effectKey } from './effectEntries.js';
import { useEffectEntryGroups } from './useEffectEntryGroups.js';
import { useImageFilePicker } from './useImageFilePicker.js';
import { useBackgroundEffectSelection } from '../devices/BackgroundEffectContext.js';

/** Every background effect as one single choice, grouped in grids. */
const BackgroundEffectPicker = () => {
	const { effect, applying, select, addImage } = useBackgroundEffectSelection();
	const { groups, focusCustomTile } = useEffectEntryGroups();
	const filePicker = useImageFilePicker({ onPick: addImage, onClose: focusCustomTile });

	const selectedKey = effectKey(effect);
	const applyingKey = applying ? effectKey(applying) : undefined;

	return (
		<>
			<Stack gap='x20'>
				{groups.map((group) => (
					<EffectGrid
						key={group.key}
						group={group}
						selectedKey={group.entries.some((entry) => entry.key === selectedKey) ? selectedKey : undefined}
						applyingKey={applyingKey}
						disabled={!!applying}
						onChoose={(entry) => (entry.effect ? select(entry.effect) : filePicker.open())}
					/>
				))}
			</Stack>
			<input {...filePicker.inputProps} />
		</>
	);
};

export default BackgroundEffectPicker;
