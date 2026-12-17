import { cx } from '../../../helpers/composeClassNames.js';
import { ItemTitle } from '../../Item/index.js';
import type { ItemPartAttributes } from '../../Item/types.js';

export const SidebarItemTitle = ({ className, ...props }: ItemPartAttributes) => (
	<ItemTitle {...props} className={cx('rcx-sidebar-item__title', className)} />
);
