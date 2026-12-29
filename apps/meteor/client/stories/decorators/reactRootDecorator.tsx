import { Box } from '@rocket.chat/fuselage';
import type { Decorator } from '@storybook/react';

/** Renders the story in the element the app mounts into, so full-screen layouts fill the viewport as they do in the app. */
export const reactRootDecorator: Decorator = (Story) => (
	<Box height='100vh'>
		<div id='react-root'>
			<Story />
		</div>
	</Box>
);
