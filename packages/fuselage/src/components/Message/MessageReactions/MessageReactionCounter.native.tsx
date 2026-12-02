import { Box } from '../../Box';

export type MessageReactionCounterProps = {
	counter: number;
	className?: string;
};

const MessageReactionCounter = ({ counter, className: _className }: MessageReactionCounterProps) => (
	<Box fontScale='micro' color='secondary-info'>
		{counter}
	</Box>
);

export default MessageReactionCounter;
