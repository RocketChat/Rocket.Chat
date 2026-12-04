import { Box } from '@rocket.chat/fuselage';

type SecurityLabelDetailsCaptionProps = {
	/** Each on a line of its own */
	lines: string[];
};

/**
 * The lines above a label's fields that say where the label comes from.
 */
const SecurityLabelDetailsCaption = ({ lines }: SecurityLabelDetailsCaptionProps) => (
	<Box fontScale='c1' color='secondary-info' marginBlockStart='x12' marginBlockEnd='x16'>
		{lines.map((line) => (
			<Box key={line}>{line}</Box>
		))}
	</Box>
);

export default SecurityLabelDetailsCaption;
