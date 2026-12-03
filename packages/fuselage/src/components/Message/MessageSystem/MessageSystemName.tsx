import { cx } from '../../../helpers/composeClassNames';
import { Box } from '../../Box';
import type { MessageNameProps } from '../MessageName';

export type MessageSystemNameProps = MessageNameProps;

const MessageSystemName = ({ className, ...props }: MessageSystemNameProps) => (
	<Box className={cx('rcx-message-system__name', className)} {...props} is='span' fontScale='p2b' />
);

export default MessageSystemName;
