import { cx } from '../../helpers/composeClassNames';
import ItemMedia, { type ItemMediaProps } from '../Item/ItemMedia';

export type MessageLeftContainerProps = ItemMediaProps;

const MessageLeftContainer = ({ className, style, ...props }: MessageLeftContainerProps) => (
	<ItemMedia {...props} className={cx('rcx-message-container--left', className)} style={{ minHeight: 40, ...style }} />
);

export default MessageLeftContainer;
