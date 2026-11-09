import type { Meta, StoryObj } from '@storybook/react';

import { MarkupHeading, MarkupList, MarkupListItem, MarkupQuote, MarkupTable, MarkupTableCell, MarkupTableRow } from './index.js';

export default {
	title: 'Data Display/Markup',
	parameters: {
		docs: {
			description: {
				component:
					'The elements a Markdown renderer puts in a text: lists, quotes, headings and tables. They look the same wherever they render, in a message or in a block.',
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

export const Table: Story = {
	render: () => (
		<MarkupTable
			head={
				<MarkupTableRow>
					<MarkupTableCell>Name</MarkupTableCell>
					<MarkupTableCell align='center'>Status</MarkupTableCell>
					<MarkupTableCell align='end'>Count</MarkupTableCell>
				</MarkupTableRow>
			}
		>
			<MarkupTableRow>
				<MarkupTableCell>Alpha</MarkupTableCell>
				<MarkupTableCell align='center'>Done</MarkupTableCell>
				<MarkupTableCell align='end'>12</MarkupTableCell>
			</MarkupTableRow>
			<MarkupTableRow tinted>
				<MarkupTableCell>Beta</MarkupTableCell>
				<MarkupTableCell align='center'>Pending</MarkupTableCell>
				<MarkupTableCell align='end'>3</MarkupTableCell>
			</MarkupTableRow>
			<MarkupTableRow>
				<MarkupTableCell>Gamma</MarkupTableCell>
				<MarkupTableCell align='center'>Blocked</MarkupTableCell>
				<MarkupTableCell align='end'>140</MarkupTableCell>
			</MarkupTableRow>
		</MarkupTable>
	),
};

const wide = ['Region', 'Instances', 'Active users', 'Messages/day', 'Uptime', 'Owner'];

export const WideTable: Story = {
	render: () => (
		<div style={{ width: 298 }}>
			<MarkupTable
				head={
					<MarkupTableRow>
						{wide.map((name) => (
							<MarkupTableCell key={name}>{name}</MarkupTableCell>
						))}
					</MarkupTableRow>
				}
			>
				{[0, 1, 2].map((row) => (
					<MarkupTableRow key={row} tinted={row % 2 === 1}>
						{wide.map((name) => (
							<MarkupTableCell key={name}>{name === 'Owner' ? 'Platform' : `${row + 1}`}</MarkupTableCell>
						))}
					</MarkupTableRow>
				))}
			</MarkupTable>
		</div>
	),
};

export const LongCellText: Story = {
	render: () => (
		<MarkupTable
			head={
				<MarkupTableRow>
					<MarkupTableCell>Step</MarkupTableCell>
					<MarkupTableCell>Details</MarkupTableCell>
				</MarkupTableRow>
			}
		>
			<MarkupTableRow>
				<MarkupTableCell>1</MarkupTableCell>
				<MarkupTableCell>
					Export the workspace settings from the admin panel and keep the file somewhere safe before you start the upgrade.
				</MarkupTableCell>
			</MarkupTableRow>
			<MarkupTableRow tinted>
				<MarkupTableCell>2</MarkupTableCell>
				<MarkupTableCell>Run the upgrade.</MarkupTableCell>
			</MarkupTableRow>
		</MarkupTable>
	),
};
