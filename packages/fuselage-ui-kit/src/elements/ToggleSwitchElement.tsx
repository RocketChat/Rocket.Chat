import { Box, ToggleSwitch } from '@rocket.chat/fuselage';
import * as UiKit from '@rocket.chat/ui-kit';

import { useUiKitState } from '../hooks/useUiKitState.js';
import type { BlockProps } from '../utils/BlockProps.js';

export type ToggleSwitchElementProps = BlockProps<UiKit.ToggleSwitchElement>;

const ToggleSwitchElement = ({ block, context, surfaceRenderer }: ToggleSwitchElementProps) => {
	const [{ value, loading }, action] = useUiKitState(block, context);
	const { options } = block;

	return (
		<Box>
			{options.map((option: UiKit.Option) => {
				const isChecked = value?.includes(option.value) ?? false;

				return (
					<Box key={option.value} paddingBlock={4}>
						<ToggleSwitch disabled={loading} value={option.value} checked={isChecked} onChange={action} />
						<Box is='label' paddingInlineStart={8}>
							{surfaceRenderer.renderTextObject(option.text, 0, UiKit.BlockContext.NONE)}
						</Box>
					</Box>
				);
			})}
		</Box>
	);
};

export default ToggleSwitchElement;
