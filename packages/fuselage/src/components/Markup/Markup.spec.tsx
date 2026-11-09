import { screen } from '@testing-library/react';

import { render } from '../../testing.js';
import { MarkupHeading, MarkupList, MarkupListItem, MarkupQuote, MarkupTable, MarkupTableCell, MarkupTableRow } from './index.js';

describe('[Markup components]', () => {
	it('marks the items of an unordered list with a bullet hidden from assistive technology', () => {
		render(
			<MarkupList kind='unordered'>
				<MarkupListItem>a</MarkupListItem>
			</MarkupList>,
		);

		expect(screen.getByRole('list').tagName).toBe('UL');
		const marker = screen.getByText('•');
		expect(marker).toHaveAttribute('aria-hidden', 'true');
		expect(screen.getByRole('listitem')).toContainElement(marker);
	});

	it('numbers the items of an ordered list', () => {
		render(
			<MarkupList kind='ordered'>
				<MarkupListItem value={3}>a</MarkupListItem>
			</MarkupList>,
		);

		expect(screen.getByRole('list').tagName).toBe('OL');
		expect(screen.getByRole('listitem')).toHaveAttribute('value', '3');
		expect(screen.getByText('3.')).toHaveAttribute('aria-hidden', 'true');
	});

	it('gives the items of a task list no marker', () => {
		render(
			<MarkupList kind='tasks'>
				<MarkupListItem>a</MarkupListItem>
			</MarkupList>,
		);

		expect(screen.getByRole('list').tagName).toBe('UL');
		expect(screen.getByRole('listitem')).toHaveTextContent(/^a$/);
	});

	it('indents the items that have a marker apart from task items', () => {
		render(
			<>
				<MarkupList kind='unordered'>
					<MarkupListItem testID='marked'>a</MarkupListItem>
				</MarkupList>
				<MarkupList kind='tasks'>
					<MarkupListItem testID='task'>b</MarkupListItem>
				</MarkupList>
			</>,
		);

		expect(screen.getByTestId('marked').className).not.toBe(screen.getByTestId('task').className);
	});

	it('styles a nested list apart from a top-level one', () => {
		render(
			<>
				<MarkupList kind='unordered' testID='top' />
				<MarkupList kind='unordered' nested testID='nested' />
			</>,
		);

		expect(screen.getByTestId('nested').className).not.toBe(screen.getByTestId('top').className);
	});

	it('indents a list nested in a task item apart from one nested in a bulleted item', () => {
		render(
			<>
				<MarkupList kind='tasks'>
					<MarkupListItem>
						a
						<MarkupList kind='unordered' nested testID='under-task' />
					</MarkupListItem>
				</MarkupList>
				<MarkupList kind='unordered'>
					<MarkupListItem>
						b
						<MarkupList kind='unordered' nested testID='under-bullet' />
					</MarkupListItem>
				</MarkupList>
			</>,
		);

		expect(screen.getByTestId('under-task').className).not.toBe(screen.getByTestId('under-bullet').className);
	});

	it('renders a quote as a blockquote', () => {
		render(<MarkupQuote>q</MarkupQuote>);

		expect(screen.getByText('q').tagName).toBe('BLOCKQUOTE');
	});

	it.each([1, 2, 3, 4] as const)('renders level %i as a heading of that level', (level) => {
		render(<MarkupHeading level={level}>h</MarkupHeading>);

		expect(screen.getByRole('heading', { level })).toHaveTextContent('h');
	});

	it('renders the head cells of a table as column headers and its body cells as data cells', () => {
		render(
			<MarkupTable
				head={
					<MarkupTableRow>
						<MarkupTableCell>Name</MarkupTableCell>
					</MarkupTableRow>
				}
			>
				<MarkupTableRow>
					<MarkupTableCell align='end'>Alpha</MarkupTableCell>
				</MarkupTableRow>
			</MarkupTable>,
		);

		expect(screen.getByRole('table')).toBeInTheDocument();
		expect(screen.getByRole('columnheader')).toHaveTextContent('Name');
		expect(screen.getByRole('cell')).toHaveTextContent('Alpha');
		expect(getComputedStyle(screen.getByRole('cell')).textAlign).toBe('end');
	});
});
