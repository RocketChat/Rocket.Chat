import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';

import { cx } from '../../helpers/composeClassNames';
import { Box } from '../Box';

export type ItemRowProps = {
	is?: ElementType;
} & Omit<AllHTMLAttributes<HTMLElement>, 'is'> &
	RefAttributes<HTMLElement>;

/**
 * A horizontal line inside `ItemContent`, such as a title with a timestamp or a description with a badge.
 */
const ItemRow = ({ is = 'div', className, ...props }: ItemRowProps) => (
	<Box is={is} {...props} flexDirection='row' alignItems='center' gap='x4' minWidth={0} className={cx('rcx-item__row', className)} />
);

export default ItemRow;
