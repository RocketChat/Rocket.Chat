import { composeStories } from '@storybook/react';
import { screen, within } from '@testing-library/react';
import { axe } from 'jest-axe';

import { MessageFileGroupMosaic, MessageFileGroupTile } from '.';
import * as stories from './MessageFileGroup.stories';
import { render } from '../../../testing';

const testCases = Object.values(composeStories(stories)).map((Story) => [Story.storyName || 'Story', Story]);

describe('[MessageFileGroup Rendering]', () => {
	test.each(testCases)('%s should have no a11y violations', async (_storyname, Story) => {
		const { container } = render(<Story />);

		const results = await axe(container);
		expect(results).toHaveNoViolations();
	});
});

describe('MessageFileGroupMosaic', () => {
	it('should lay four squares out as two rows of two', () => {
		render(
			<MessageFileGroupMosaic aspectRatios={[1, 1, 1, 1]}>
				{[1, 2, 3, 4].map((n) => (
					<MessageFileGroupTile key={n} aspectRatio={1} aria-label={`Photo ${n}`} />
				))}
			</MessageFileGroupMosaic>,
		);

		const rows = screen.getByRole('list').querySelectorAll('.rcx-message-file-group__row');

		expect(rows).toHaveLength(2);
		expect(within(rows[0] as HTMLElement).getAllByRole('listitem')).toHaveLength(2);
		expect(within(rows[1] as HTMLElement).getAllByRole('listitem')).toHaveLength(2);
	});
});

describe('MessageFileGroupTile', () => {
	it('should hand its shape to the styles', () => {
		render(<MessageFileGroupTile aspectRatio={1.5} aria-label='Photo' />);

		const tile = screen.getByRole('listitem');

		expect(tile.style.getPropertyValue('--rcx-message-file-group-tile-ratio')).toBe('1.5');
		expect(tile).not.toHaveClass('rcx-message-file-group__tile--natural');
	});

	it('should show the only image of a group at the width it was sent at', () => {
		render(<MessageFileGroupTile aspectRatio={2} naturalWidth={200} aria-label='Photo' />);

		const tile = screen.getByRole('listitem');

		expect(tile).toHaveClass('rcx-message-file-group__tile--natural');
		expect(tile.style.getPropertyValue('--rcx-message-file-group-tile-natural-width')).toBe('200');
	});

	it('should mark the file a link jumped to', () => {
		render(<MessageFileGroupTile aspectRatio={1} highlighted aria-label='Photo' />);

		expect(screen.getByRole('listitem')).toHaveClass('rcx-message-file-group__tile--highlighted');
	});

	it('should draw how many files are left out instead of its badges, hidden from assistive technology', () => {
		render(<MessageFileGroupTile aspectRatio={1} overflowCount={3} badges={<span>badge</span>} aria-label='Photo' />);

		expect(screen.getByText('+3')).toHaveAttribute('aria-hidden', 'true');
		expect(screen.queryByText('badge')).not.toBeInTheDocument();
	});

	it('should show its badges when no file is left out', () => {
		render(<MessageFileGroupTile aspectRatio={1} badges={<span>badge</span>} aria-label='Photo' />);

		expect(screen.getByText('badge')).toBeInTheDocument();
	});
});
