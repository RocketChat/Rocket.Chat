import { cx } from '../../helpers/composeClassNames.js';
import ItemMeta, { type ItemMetaProps } from '../Item/ItemMeta.js';

export type MessageTimestampProps = Omit<ItemMetaProps, 'is'>;

const MessageTimestamp = ({ className, ...props }: MessageTimestampProps) => (
	<ItemMeta is='span' {...props} className={cx('rcx-message-header__time', className)} />
);

export default MessageTimestamp;
