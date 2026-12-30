import type { Decorator } from '@storybook/react';

/** Renders a modal story inside the element the app's modal region provides. */
export const modalRootDecorator: Decorator = (Story) => (
	<div id='modal-root'>
		<Story />
	</div>
);
