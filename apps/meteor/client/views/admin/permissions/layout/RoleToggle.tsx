import { Box, Throbber } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type RoleToggleProps = {
	/** The checkbox that grants the permission to the role. */
	control: ReactNode;
	/** The role's name, kept invisible so the cell is as wide as the role's column header. */
	label: string;
	/** Shows a spinner in place of the name while the change is saved. */
	busy?: boolean;
};

/**
 * Whether a role has a permission, in the role's column of the permissions table.
 */
const RoleToggle = ({ control, label, busy }: RoleToggleProps) => (
	<Box display='flex' alignItems='center' gap='x4'>
		{control}
		{busy ? (
			<Throbber size='x12' />
		) : (
			<Box display='inline' color='hint' invisible>
				{label}
			</Box>
		)}
	</Box>
);

export default RoleToggle;
