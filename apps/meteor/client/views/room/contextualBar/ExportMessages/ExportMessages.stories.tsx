import type { StoryObj, Meta } from '@storybook/react';

import { appRoot } from '../../../../stories/appRoot';
import { contextualbarDecorator, roomDecorator } from '../../../../stories/decorators';
import ExportMessages from './index';

export default {
	component: ExportMessages,
	parameters: {
		layout: 'fullscreen',
		...appRoot((root) => root.withJohnDoe().withPermission('export-messages-as-pdf')),
	},
	decorators: [contextualbarDecorator, roomDecorator({ roomOverrides: { name: 'general' } })],
} satisfies Meta<typeof ExportMessages>;

export const Default: StoryObj<typeof ExportMessages> = {
	name: 'ExportMessages',
};
