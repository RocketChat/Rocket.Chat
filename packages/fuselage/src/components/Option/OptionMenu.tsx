import { cx } from '../../helpers/composeClassNames.js';
import { ItemActions, type ItemActionsProps } from '../Item/index.js';
import { wrapText } from '../Item/wrapText.js';

export type OptionMenuProps = Omit<ItemActionsProps, 'reveal' | 'justify'>;

const OptionMenu = ({ className, children, ...props }: OptionMenuProps) => (
	<ItemActions {...props} reveal='hover' className={cx('rcx-option__menu-wrapper', className)}>
		{wrapText(children)}
	</ItemActions>
);

export default OptionMenu;
