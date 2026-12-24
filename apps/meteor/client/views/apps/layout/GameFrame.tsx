import { Box } from '@rocket.chat/fuselage';

export type GameFrameProps = {
	title: string;
	src: string;
};

/**
 * A game, embedded across the contextual bar's content.
 */
const GameFrame = ({ title, src }: GameFrameProps) => (
	<Box paddingBlock='x16'>
		<iframe title={title} style={{ position: 'absolute', width: '95%', height: '80%' }} src={src} />
	</Box>
);

export default GameFrame;
