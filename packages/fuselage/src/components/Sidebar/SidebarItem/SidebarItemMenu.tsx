import { appendClassName } from '../../../helpers/appendClassName.js';
import { cx } from '../../../helpers/composeClassNames.js';
import { patchChildren } from '../../../helpers/patchChildren.js';
import { ItemActions } from '../../Item/index.js';
import type { ItemPartAttributes } from '../../Item/types.js';

export const SidebarItemMenu = ({ children, className, ...props }: ItemPartAttributes) => (
	<ItemActions {...props} reveal='hover' className={cx('rcx-sidebar-item__menu-wrapper', className)}>
		{patchChildren(
			<span className='rcx-box rcx-box--full rcx-sidebar-item__menu'>{children}</span>,
			(childProps: { className: string | string[] }) => ({
				className: appendClassName(childProps.className, 'rcx-sidebar-item__menu'),
			}),
		)}
	</ItemActions>
);
