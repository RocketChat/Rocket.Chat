import type { MessageEmojiBaseProps } from '../MessageEmojiBase';
import MessageEmojiBase from '../MessageEmojiBase';

export type MessageReactionEmojiProps = MessageEmojiBaseProps;

const MessageReactionEmoji = (props: MessageReactionEmojiProps) => (
	<MessageEmojiBase className='rcx-message-reactions__emoji' {...props} />
);

export default MessageReactionEmoji;
