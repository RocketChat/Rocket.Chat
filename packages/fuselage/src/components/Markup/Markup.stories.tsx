import type { Meta, StoryObj } from '@storybook/react';

import { MarkupHeading, MarkupList, MarkupListItem, MarkupQuote } from '.';

export default {
	title: 'Data Display/Markup',
	parameters: {
		docs: {
			description: {
				component:
					'The elements a Markdown renderer puts in a text: lists, quotes and headings. They look the same wherever they render, in a message or in a block.',
			},
		},
	},
} satisfies Meta;

type Story = StoryObj;

export const Lists: Story = {
	render: () => (
		<>
			<MarkupList kind='unordered'>
				<MarkupListItem>First</MarkupListItem>
				<MarkupListItem>
					Second
					<MarkupList kind='unordered' nested>
						<MarkupListItem>Nested</MarkupListItem>
					</MarkupList>
				</MarkupListItem>
			</MarkupList>
			<MarkupList kind='ordered'>
				<MarkupListItem value={1}>First</MarkupListItem>
				<MarkupListItem value={2}>Second</MarkupListItem>
			</MarkupList>
			<MarkupList kind='tasks'>
				<MarkupListItem>A task</MarkupListItem>
			</MarkupList>
		</>
	),
};

export const Quote: Story = {
	render: () => <MarkupQuote>A quoted text</MarkupQuote>,
};

export const Headings: Story = {
	render: () => (
		<>
			<MarkupHeading level={1}>Heading 1</MarkupHeading>
			<MarkupHeading level={2}>Heading 2</MarkupHeading>
			<MarkupHeading level={3}>Heading 3</MarkupHeading>
			<MarkupHeading level={4}>Heading 4</MarkupHeading>
		</>
	),
};
