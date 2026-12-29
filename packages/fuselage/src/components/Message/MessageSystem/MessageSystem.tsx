import { cx } from '../../../helpers/composeClassNames.js';
import Item from '../../Item/Item.js';
import type { ItemAttributes } from '../../Item/types.js';

export type MessageSystemProps = {
	isSelected?: boolean;
} & ItemAttributes;

const MessageSystem = ({ isSelected, className, ...props }: MessageSystemProps) => (
	<Item
		{...props}
		align='start'
		inset='lg'
		insetBlock='sm'
		multiline
		selected={isSelected}
		className={cx('rcx-message-system', className)}
	/>
);

export default MessageSystem;
