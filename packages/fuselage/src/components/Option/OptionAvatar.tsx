import { cx } from '../../helpers/composeClassNames.js';
import { ItemMedia } from '../Item/index.js';
import type { ItemPartAttributes } from '../Item/types.js';
import { wrapText } from '../Item/wrapText.js';

export type OptionAvatarProps = ItemPartAttributes;

const OptionAvatar = ({ className, children, ...props }: OptionAvatarProps) => (
	<ItemMedia {...props} className={cx('rcx-option__avatar', className)}>
		{wrapText(children)}
	</ItemMedia>
);

export default OptionAvatar;
