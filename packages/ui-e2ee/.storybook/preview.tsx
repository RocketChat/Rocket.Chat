import { mockAppRoot } from '@rocket.chat/mock-providers';
import { appRootDecorator, languageGlobalTypes, languageInitialGlobals } from '@rocket.chat/storybook-config/app-root';
import { parameters, decorators } from '@rocket.chat/storybook-config/preview';
import type { Decorator, Preview } from '@storybook/react';

// Dialogs are portalled out of the root, which must still have a size for the visual tests to find it.
const canvas: Decorator = (Story) => (
	<div style={{ minHeight: '100vh', boxSizing: 'border-box', padding: 24 }}>
		<Story />
	</div>
);

const preview: Preview = {
	parameters: {
		...parameters,
	},
	decorators: [canvas, ...decorators, appRootDecorator(mockAppRoot)],
	globalTypes: languageGlobalTypes,
	initialGlobals: languageInitialGlobals,
};

export default preview;
