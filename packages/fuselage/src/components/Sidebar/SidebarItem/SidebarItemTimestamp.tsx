import { useMemo } from 'react';

import { cx } from '../../../helpers/composeClassNames';
import { ItemMeta } from '../../Item';
import { ItemContext, useItemContext } from '../../Item/ItemContext';
import type { ItemPartAttributes } from '../../Item/types';

export type SidebarItemTimestampProps = ItemPartAttributes & {
	/** Whether the time takes the row's emphasis; it follows the row unless set. */
	highlighted?: boolean;
};

/**
 * The time of a room's last activity. On an unread room it takes the info color, so the room stands out from the read
 * ones at a glance.
 */
export const SidebarItemTimestamp = ({ className, highlighted, ...props }: SidebarItemTimestampProps) => {
	const item = useItemContext();
	const value = useMemo(() => (highlighted === undefined ? item : { ...item, highlighted }), [item, highlighted]);
	// The info color is too faint on the selected surface, where the time keeps the emphasis of its row
	const tone = value.highlighted && !value.selected ? 'info' : 'default';

	return (
		<ItemContext.Provider value={value}>
			<ItemMeta {...props} tone={tone} className={cx('rcx-sidebar-item__timestamp', className)} />
		</ItemContext.Provider>
	);
};
