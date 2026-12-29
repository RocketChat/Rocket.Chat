import { cx } from '../../helpers/composeClassNames.js';
import { ItemMedia } from '../Item/index.js';
import type { ItemPartAttributes } from '../Item/types.js';
import { wrapText } from '../Item/wrapText.js';

export type OptionColumnProps = ItemPartAttributes;

/**
 * A slot of at least 20px for a status, an emoji or a short label. Empty, it lines up rows with and without icons.
 */
const OptionColumn = ({ className, children, ...props }: OptionColumnProps) => (
	<ItemMedia {...props} variant='slot' className={cx('rcx-option__column', className)}>
		{wrapText(children)}
	</ItemMedia>
);

export default OptionColumn;
