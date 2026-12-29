import { cx } from '../../../helpers/composeClassNames.js';
import { ItemContent } from '../../Item/index.js';
import type { ItemPartAttributes } from '../../Item/types.js';

export const SidebarItemCol = ({ className, ...props }: ItemPartAttributes) => (
	<ItemContent {...props} className={cx('rcx-sidebar-item__col', className)} />
);
