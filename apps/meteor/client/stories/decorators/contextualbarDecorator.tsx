import { Box } from '@rocket.chat/fuselage';
import { Contextualbar } from '@rocket.chat/ui-client';
import type { Decorator } from '@storybook/react';

/** Renders a room panel inside a full-height contextual bar, as it appears beside a room. */
export const contextualbarDecorator: Decorator = (Story) => (
	<Box height='100vh'>
		<Contextualbar>
			<Story />
		</Contextualbar>
	</Box>
);
