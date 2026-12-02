import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';

import { cx } from '../../helpers/composeClassNames';
import { Box } from '../Box';

export type ItemContentProps = {
	is?: ElementType;
} & Omit<AllHTMLAttributes<HTMLElement>, 'is'> &
	RefAttributes<HTMLElement>;

/**
 * The flexible, truncating column that holds the title and description, or one `ItemRow` per line.
 */
const ItemContent = ({ is = 'div', className, ...props }: ItemContentProps) => (
	<Box is={is} {...props} flexDirection='column' flexGrow={1} flexShrink={1} minWidth={0} className={cx('rcx-item__content', className)} />
);

export default ItemContent;
