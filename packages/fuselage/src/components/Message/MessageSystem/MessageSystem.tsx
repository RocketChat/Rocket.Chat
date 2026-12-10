import { cx } from '../../../helpers/composeClassNames';
import Item from '../../Item/Item';
import type { ItemAttributes } from '../../Item/types';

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
