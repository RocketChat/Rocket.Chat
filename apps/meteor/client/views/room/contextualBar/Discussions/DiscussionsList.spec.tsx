import { mockAppRoot } from '@rocket.chat/mock-providers';
import { composeStories } from '@storybook/react';
import { render, screen, within } from '@testing-library/react';
import { axe } from 'jest-axe';
import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';
import * as React from 'react';
import { Children, forwardRef, isValidElement } from 'react';

import { createFakeRoom } from '../../../../../tests/mocks/data';
import { expectListKeyboard, listWrapper } from '../../../../../tests/mocks/utils/listContract';
import * as stories from './DiscussionsList.stories';
import DiscussionsListContextBar from './DiscussionsListContextBar';

const fakeRoom = createFakeRoom({ t: 'c' });

jest.mock('../../contexts/RoomContext', () => ({
	...jest.requireActual('../../contexts/RoomContext'),
	useRoom: () => fakeRoom,
}));

jest.mock('../../../../../lib/i18n', () => ({
	t: (key: string) => key,
}));

jest.mock('../../../../lib/rooms/roomCoordinator', () => ({
	roomCoordinator: {
		getRoomDirectives: jest.fn(() => ({})),
	},
}));

const mockVirtualizerHandle = {
	scrollToIndex: jest.fn(),
	scrollTo: jest.fn(),
	findItemIndex: jest.fn((offset: number) => offset),
	scrollOffset: 0,
	scrollSize: 1000,
	viewportSize: 300,
};

type MockVListProps = {
	children: ReactNode;
	onScroll?: (offset: number) => void;
	as?: React.ElementType;
	item?: React.ElementType;
	shift?: boolean;
	style?: CSSProperties;
	className?: string;
};

jest.mock('virtua', () => {
	return {
		Virtualizer: React.forwardRef(
			(
				{ children, onScroll, as: asRoot = 'div', item: asItem = 'div', shift: _shift, style, className }: MockVListProps,
				ref: React.Ref<unknown>,
			) => {
				React.useImperativeHandle(ref, () => mockVirtualizerHandle);
				const Root = asRoot;
				const Item = asItem;
				const wrapped = Children.map(children, (child, index) => {
					const key = isValidElement(child) && child.key != null ? String(child.key) : `row-${index}`;
					return <Item key={key}>{child}</Item>;
				});

				return (
					<Root
						className={className}
						data-testid='discussions-virtual-list'
						style={style ?? { height: '100%' }}
						onScroll={() => onScroll?.(mockVirtualizerHandle.scrollOffset)}
					>
						{wrapped}
					</Root>
				);
			},
		),
	};
});

jest.mock('@rocket.chat/ui-client', () => ({
	...jest.requireActual('@rocket.chat/ui-client'),
	CustomVirtuaScrollbars: forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(function CustomVirtuaScrollbars(
		{ children, ...props },
		ref,
	) {
		// oxlint-disable-next-line testing-library/no-node-access
		const content = isValidElement<{ children?: ReactNode }>(children) && children.type === 'div' ? children.props.children : children;

		return (
			<div ref={ref} {...props}>
				{content}
			</div>
		);
	}),
}));

const composed = composeStories(stories);
const testCases = Object.values(composed).map((Story) => [Story.storyName || 'Story', Story] as const);

describe('DiscussionsList', () => {
	it('renders Default with virtual list and discussion rows', () => {
		const { Default } = composed;
		render(<Default />);

		const list = screen.getByTestId('discussions-virtual-list');
		expect(list).toBeInTheDocument();
		expect(list.tagName.toLowerCase()).toBe('ul');
		expect(within(list).getAllByRole('listitem')).toHaveLength(10);
		expect(within(list).getAllByText('user.name')).toHaveLength(10);
	});

	it('renders Empty without virtual list', () => {
		const { Empty } = composed;
		render(<Empty />);

		expect(screen.queryByTestId('discussions-virtual-list')).not.toBeInTheDocument();
		expect(screen.getByText('No_Discussions_found')).toBeInTheDocument();
	});

	it('renders Loading without virtual list', () => {
		const { Loading } = composed;
		render(<Loading />);

		expect(screen.queryByTestId('discussions-virtual-list')).not.toBeInTheDocument();
	});
});

describe('DiscussionsListContextBar', () => {
	it('should display an error message when the request fails', async () => {
		render(<DiscussionsListContextBar />, {
			wrapper: mockAppRoot()
				.withJohnDoe()
				.withRoom(fakeRoom)
				.withEndpoint(
					'GET',
					'/v1/chat.getDiscussions',
					jest.fn().mockRejectedValue({ success: false, error: 'error-not-allowed', errorType: 'error-not-allowed' }),
				)
				.build(),
		});

		expect(await screen.findByText('Something_went_wrong')).toBeInTheDocument();
		expect(screen.getByText('error-not-allowed')).toBeInTheDocument();
	});
});

test.each(testCases)('%s should have no a11y violations', async (_storyname, Story) => {
	const { container } = render(<Story />);

	const results = await axe(container);
	expect(results).toHaveNoViolations();
});

it('follows the keyboard model of a list of rows', async () => {
	render(<composed.Default />, { wrapper: listWrapper() });

	const list = screen.getByTestId('discussions-virtual-list');
	// oxlint-disable-next-line testing-library/no-node-access -- the keyboard contract needs the element currently owning the roving tab stop
	await expectListKeyboard(list, list.querySelector<HTMLElement>('.rcx-message[tabindex="0"]') ?? undefined);
});
