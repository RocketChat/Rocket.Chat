import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { SubscriptionWithRoom } from '@rocket.chat/ui-contexts';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';

import DraftsPanel from './DraftsPanel';
import { getDrafts } from './useDrafts';
import { createFakeSubscription } from '../../../tests/mocks/data';
import type { RoomListRowDraft } from '../RoomList/SidebarItemTemplateWithData';

type MockGroup = { key: string; group: unknown; items: unknown[] };

jest.mock('../components/SidebarVirtualList', () => ({
	__esModule: true,
	default: ({
		groups,
		renderItem,
		getItemKey,
	}: {
		groups: MockGroup[];
		renderItem: (item: unknown, itemIndex: number, group: unknown, groupIndex: number, rowIndex: number) => ReactNode;
		getItemKey: (item: unknown, itemIndex: number, group: unknown, groupIndex: number) => string;
	}) => (
		<div>
			{groups.flatMap(({ group, items }, groupIndex) =>
				items.map((item, itemIndex) => (
					<div key={getItemKey(item, itemIndex, group, groupIndex)}>{renderItem(item, itemIndex, group, groupIndex, itemIndex)}</div>
				)),
			)}
		</div>
	),
}));

jest.mock('../RoomList/SidebarItemTemplateWithData', () => ({
	__esModule: true,
	default: ({ room, draft }: { room: SubscriptionWithRoom; draft?: RoomListRowDraft }) => (
		<div>{draft?.tmid ? `${room.name} thread ${draft.tmid}: ${draft.text}` : `${room.name}: ${draft?.text}`}</div>
	),
}));

jest.mock('../hooks/useRingingCalls', () => ({
	useRingingCalls: () => new Map(),
}));

jest.mock('../hooks/useShortcutOpenMenu', () => ({
	useShortcutOpenMenu: () => () => undefined,
}));

const bothDrafts = createFakeSubscription({ rid: 'general', name: 'general', open: true, draft: 'hello', threadDrafts: { t1: 'reply' } });
const threadDraft = createFakeSubscription({ rid: 'random', name: 'random', open: true, draft: undefined, threadDrafts: { t2: 'answer' } });
const noDraft = createFakeSubscription({ rid: 'sandbox', name: 'sandbox', open: true, draft: undefined, threadDrafts: undefined });

const renderPanel = (subscriptions: SubscriptionWithRoom[]) =>
	render(<DraftsPanel />, {
		wrapper: mockAppRoot()
			.withSubscriptions(subscriptions)
			.withTranslations('en', 'core', { Drafts: 'Drafts', No_drafts: 'No drafts' })
			.build(),
	});

describe('DraftsPanel', () => {
	it('lists one row per draft, the room draft and each thread draft apart', () => {
		renderPanel([bothDrafts, threadDraft, noDraft]);

		expect(screen.getByRole('heading', { name: 'Drafts' })).toBeInTheDocument();
		expect(screen.getByText('general: hello')).toBeInTheDocument();
		expect(screen.getByText('general thread t1: reply')).toBeInTheDocument();
		expect(screen.getByText('random thread t2: answer')).toBeInTheDocument();
		expect(screen.queryByText(/sandbox/)).not.toBeInTheDocument();
	});

	it('shows the empty state when no room holds a draft', () => {
		renderPanel([noDraft]);

		expect(screen.getByText('No drafts')).toBeInTheDocument();
	});
});

describe('getDrafts', () => {
	it('skips empty thread drafts and archived rooms', () => {
		const archived = createFakeSubscription({ name: 'old', archived: true, draft: 'hello' });
		const emptyThread = createFakeSubscription({ name: 'quiet', draft: undefined, threadDrafts: { t3: '' } });

		expect(getDrafts([archived, emptyThread, bothDrafts]).map(({ key }) => key)).toEqual([bothDrafts._id, `${bothDrafts._id}:t1`]);
	});
});
