import { cx } from '../../helpers/composeClassNames.js';
import { ItemGroupHeader, ItemGroupTitle, type ItemGroupHeaderProps } from '../Item/index.js';

export type OptionTitleProps = Omit<ItemGroupHeaderProps, 'is' | 'inset'>;

const OptionTitle = ({ children, className, ...props }: OptionTitleProps) => (
	<ItemGroupHeader {...props} inset='md' className={cx('rcx-option__title', className)}>
		<ItemGroupTitle>{children}</ItemGroupTitle>
	</ItemGroupHeader>
);

export default OptionTitle;
