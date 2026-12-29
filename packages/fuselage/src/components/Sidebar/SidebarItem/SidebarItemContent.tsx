import { cx } from '../../../helpers/composeClassNames.js';
import { ItemDescription } from '../../Item/index.js';
import type { ItemPartAttributes } from '../../Item/types.js';

export const SidebarItemContent = ({ className, ...props }: ItemPartAttributes) => (
	<ItemDescription {...props} fill className={cx('rcx-sidebar-item__subtitle', className)} />
);
