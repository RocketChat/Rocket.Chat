import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';
import { Children } from 'react';

import ChipList from '../ChipList';

export type AppliedFiltersProps = {
	/** One removable `Chip` per filter applied. */
	children: ReactNode;
};

/**
 * The filters applied, as removable chips between a `FilterBar` and its list; nothing when none apply.
 */
const AppliedFilters = ({ children }: AppliedFiltersProps) => {
	if (Children.toArray(children).length === 0) {
		return null;
	}

	return (
		<Box marginBlockEnd='x12'>
			<ChipList>{children}</ChipList>
		</Box>
	);
};

export default AppliedFilters;
