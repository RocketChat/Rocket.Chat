import { cx } from '../../../helpers/composeClassNames.js';
import Item, { type ItemAttributes } from '../../Item/Item.js';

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
