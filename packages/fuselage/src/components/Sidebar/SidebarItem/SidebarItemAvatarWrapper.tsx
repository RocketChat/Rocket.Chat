import { cx } from '../../../helpers/composeClassNames.js';
import { ItemMedia } from '../../Item/index.js';
import type { ItemPartAttributes } from '../../Item/types.js';

export const SidebarItemAvatarWrapper = ({ className, ...props }: ItemPartAttributes) => (
	<ItemMedia {...props} className={cx('rcx-sidebar-item__avatar', className)} />
);
