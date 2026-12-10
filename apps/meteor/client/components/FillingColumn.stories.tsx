import { Box, Callout, Scrollable } from '@rocket.chat/fuselage';
import { Page, PageContent, PageHeader } from '@rocket.chat/ui-client';
import type { Meta, StoryObj } from '@storybook/react';

import FillingColumn from './FillingColumn';

const lines = Array.from({ length: 80 }, (_, index) => `Line ${index + 1}`);

const meta = {
	component: FillingColumn,
	parameters: {
		layout: 'fullscreen',
	},
	decorators: [
		(Story) => (
			<div style={{ display: 'flex', height: '100vh' }}>
				<Page>
					<PageHeader title='Page' />
					<PageContent>
						<Story />
					</PageContent>
				</Page>
			</div>
		),
	],
	args: {
		gap: 'x16',
		children: (
			<>
				<Callout title='A block of its own height'>The last block takes the rest of the page and scrolls.</Callout>
				<Scrollable vertical>
					<Box>
						{lines.map((line) => (
							<p key={line}>{line}</p>
						))}
					</Box>
				</Scrollable>
			</>
		),
	},
} satisfies Meta<typeof FillingColumn>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
