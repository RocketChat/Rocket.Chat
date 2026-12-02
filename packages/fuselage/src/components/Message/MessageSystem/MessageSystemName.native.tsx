import { Box } from '../../Box';
import type { MessageNameProps } from '../MessageName';

export type MessageSystemNameProps = MessageNameProps;

const MessageSystemName = ({ className: _className, ...props }: MessageSystemNameProps) => (
	<Box is='span' {...props} fontScale='p2b' />
);

export default MessageSystemName;
