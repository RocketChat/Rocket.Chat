import { cx } from '../../../helpers/composeClassNames';
import { ItemDescription } from '../../Item';
import type { ItemPartAttributes } from '../../Item/types';

export const SidebarItemContent = ({ className, ...props }: ItemPartAttributes) => (
	<ItemDescription {...props} fill className={cx('rcx-sidebar-item__subtitle', className)} />
);
