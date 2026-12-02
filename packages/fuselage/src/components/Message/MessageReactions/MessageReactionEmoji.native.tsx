import MessageEmojiBase from '../MessageEmojiBase';
import type { MessageEmojiBaseProps } from '../MessageEmojiBase';

export type MessageReactionEmojiProps = MessageEmojiBaseProps;

const MessageReactionEmoji = ({ className: _className, ...props }: MessageReactionEmojiProps) => (
	<MessageEmojiBase {...props} />
);

export default MessageReactionEmoji;
