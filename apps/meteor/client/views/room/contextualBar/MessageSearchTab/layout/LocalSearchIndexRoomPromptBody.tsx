import { Stack } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type LocalSearchIndexRoomPromptBodyProps = {
	description: ReactNode;
	actions: ReactNode;
};

/** The body of the prompt to index a room: a description, and under it a row of actions that wraps. */
const LocalSearchIndexRoomPromptBody = ({ description, actions }: LocalSearchIndexRoomPromptBodyProps) => (
	<Stack gap='x8'>
		{description}
		<Stack direction='row' align='center' gap='x8' wrap>
			{actions}
		</Stack>
	</Stack>
);

export default LocalSearchIndexRoomPromptBody;
