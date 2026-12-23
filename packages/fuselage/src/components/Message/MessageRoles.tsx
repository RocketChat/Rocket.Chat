import { cx } from '../../helpers/composeClassNames.js';
import ItemRow, { type ItemRowProps } from '../Item/ItemRow.js';

export type MessageRolesProps = ItemRowProps;

const MessageRoles = ({ className, ...props }: MessageRolesProps) => (
	<ItemRow {...props} className={cx('rcx-message-header__roles', className)} />
);

export default MessageRoles;
