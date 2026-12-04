import { Box } from '../../Box';

export type MessageReactionCounterProps = {
	counter: number;
	className?: string;
};

const MessageReactionCounter = ({ counter, className }: MessageReactionCounterProps) => (
	<Box
		className={['rcx-message-reactions__counter', className].filter(Boolean).join(' ')}
		is='span'
		fontScale='micro'
		color='secondary-info'
	>
		{counter}
	</Box>
);

export default MessageReactionCounter;
