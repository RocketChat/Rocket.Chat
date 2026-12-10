import { useMemo } from 'react';

import { cx } from '../../../helpers/composeClassNames.js';
import { ItemContext, useItemContext } from '../../Item/ItemContext.js';
import { ItemMeta } from '../../Item/index.js';
import type { ItemPartAttributes } from '../../Item/types.js';

export type SidebarItemTimestampProps = ItemPartAttributes & {
	/** Whether the time takes the row's emphasis; it follows the row unless set. */
	highlighted?: boolean;
};

export const SidebarItemTimestamp = ({ className, highlighted, ...props }: SidebarItemTimestampProps) => {
	const item = useItemContext();
	const value = useMemo(() => (highlighted === undefined ? item : { ...item, highlighted }), [item, highlighted]);

	return (
		<ItemContext.Provider value={value}>
			<ItemMeta {...props} className={cx('rcx-sidebar-item__timestamp', className)} />
		</ItemContext.Provider>
	);
};
