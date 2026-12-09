import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { SubscriptionWithRoom } from '@rocket.chat/ui-contexts';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';

import DraftsPanel, { getDraftThreadId } from './DraftsPanel';
import { createFakeSubscription } from '../../../tests/mocks/data';

type MockGroup = { key: string; group: unknown; items: SubscriptionWithRoom[] };

jest.mock('../components/SidebarVirtualList', () => ({
	__esModule: true,
	default: ({
		groups,
		renderItem,
	}: {
		groups: MockGroup[];
		renderItem: (item: SubscriptionWithRoom, itemIndex: number, group: unknown, groupIndex: number, rowIndex: number) => ReactNode;
	}) => (
		<div>
			{groups.flatMap(({ group, items }, groupIndex) =>
				items.map((item, itemIndex) => <div key={item._id}>{renderItem(item, itemIndex, group, groupIndex, itemIndex)}</div>),
			)}
		</div>
	),
}));

jest.mock('../RoomList/RoomListRow', () => ({
	__esModule: true,
	default: ({ item }: { item: SubscriptionWithRoom }) => <div>{item.name}</div>,
}));

jest.mock('../hooks/useRingingCalls', () => ({
	useRingingCalls: () => new Map(),
}));

jest.mock('../hooks/useShortcutOpenMenu', () => ({
	useShortcutOpenMenu: () => () => undefined,
}));

const roomDraft = createFakeSubscription({ rid: 'general', name: 'general', open: true, draft: 'hello' });
const threadDraft = createFakeSubscription({ rid: 'random', name: 'random', open: true, threadDrafts: { tmid: 'reply' } });
const noDraft = createFakeSubscription({ rid: 'sandbox', name: 'sandbox', open: true });

const renderPanel = (subscriptions: SubscriptionWithRoom[]) =>
	render(<DraftsPanel />, {
		wrapper: mockAppRoot()
			.withSubscriptions(subscriptions)
			.withTranslations('en', 'core', { Drafts: 'Drafts', No_drafts: 'No drafts' })
			.build(),
	});

describe('DraftsPanel', () => {
	it('lists the rooms holding a room or thread draft', () => {
		renderPanel([roomDraft, threadDraft, noDraft]);

		expect(screen.getByRole('heading', { name: 'Drafts' })).toBeInTheDocument();
		expect(screen.getByText('general')).toBeInTheDocument();
		expect(screen.getByText('random')).toBeInTheDocument();
		expect(screen.queryByText('sandbox')).not.toBeInTheDocument();
	});

	it('shows the empty state when no room holds a draft', () => {
		renderPanel([noDraft]);

		expect(screen.getByText('No drafts')).toBeInTheDocument();
	});
});

describe('getDraftThreadId', () => {
	it('opens the room when it holds a room draft, even with thread drafts', () => {
		expect(getDraftThreadId(createFakeSubscription({ draft: 'hello', threadDrafts: { tmid: 'reply' } }))).toBeUndefined();
	});

	it('opens the thread holding a draft when the room has none', () => {
		expect(getDraftThreadId(createFakeSubscription({ draft: undefined, threadDrafts: { empty: '', tmid: 'reply' } }))).toBe('tmid');
	});
});
