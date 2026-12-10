import { cx } from '../../../helpers/composeClassNames.js';
import { ItemRow, type ItemRowProps } from '../../Item/index.js';

export const SidebarItemRow = ({ className, ...props }: ItemRowProps) => (
	<ItemRow {...props} fixedHeight className={cx('rcx-sidebar-item__row', className)} />
);
