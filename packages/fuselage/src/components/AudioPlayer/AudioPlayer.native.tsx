import type { ReactNode } from 'react';

import { Box } from '../Box';

type AudioPlayerProps = {
	src: string;
	children?: ReactNode;
	[key: string]: unknown;
};

const AudioPlayer = ({ src: _src, ...props }: AudioPlayerProps) => (
	<Box
		{...props}
		flexDirection='row'
		alignItems='center'
		padding='x8'
		borderWidth='default'
		borderColor='extra-light'
		borderRadius='medium'
	>
		<Box fontScale='c1' color='secondary-info'>
			Audio playback not available on this platform
		</Box>
	</Box>
);

export default AudioPlayer;
