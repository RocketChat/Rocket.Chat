import { Box, Text } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type ChannelSelectionCellProps = {
	/** The checkbox that selects the channel; it carries `checkboxId`. */
	checkbox: ReactNode;
	checkboxId: string;
	/** The channel's type icon. */
	icon: ReactNode;
	/** Shown after the name, such as a warning icon. */
	addon?: ReactNode;
	/** The channel can't be selected, so its name isn't a click target. */
	disabled?: boolean;
	children: ReactNode;
};

/**
 * A channel a person can select in a table: the checkbox, then the channel's icon and name as its label.
 */
const ChannelSelectionCell = ({ checkbox, checkboxId, icon, addon, disabled, children }: ChannelSelectionCellProps) => (
	<Box display='flex' alignItems='center' maxWidth='x284'>
		{checkbox}
		<Box
			is='label'
			htmlFor={checkboxId}
			display='flex'
			alignItems='center'
			gap='x8'
			paddingInline='x8'
			withTruncatedText
			style={{ cursor: disabled ? undefined : 'pointer' }}
		>
			{icon}
			<Text truncate>{children}</Text>
			{addon}
		</Box>
	</Box>
);

export default ChannelSelectionCell;
