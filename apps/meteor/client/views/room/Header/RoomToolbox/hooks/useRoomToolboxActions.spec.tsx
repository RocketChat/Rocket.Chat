import { mockAppRoot } from '@rocket.chat/mock-providers';
import { LayoutContext } from '@rocket.chat/ui-contexts';
import type { LayoutContextValue, RoomToolboxActionConfig } from '@rocket.chat/ui-contexts';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';

import FakeRoomProvider from '../../../../../../tests/mocks/client/FakeRoomProvider';
import { useRoomToolboxActions } from './useRoomToolboxActions';

const MockTabComponent = () => <div>tab</div>;

describe('useRoomToolboxActions', () => {
	it('should return an empty array if there are no actions', () => {
		const { result } = renderHook(() => useRoomToolboxActions({ actions: [], openTab: () => undefined }), {
			wrapper: mockAppRoot()
				.wrap((children) => <FakeRoomProvider roomOverrides={{ t: 'c' }}>{children}</FakeRoomProvider>)
				.build(),
		});
		expect(result.current.featuredActions).toEqual([]);
		expect(result.current.hiddenActions).toEqual([]);
		expect(result.current.visibleActions).toEqual([]);
	});

	it('should return apps actions only inside hiddenActions', () => {
		const { result } = renderHook(() => useRoomToolboxActions({ actions: appsActions, openTab: () => undefined }), {
			wrapper: mockAppRoot()
				.wrap((children) => <FakeRoomProvider roomOverrides={{ t: 'c' }}>{children}</FakeRoomProvider>)
				.build(),
		});
		const appsSection = result.current.hiddenActions[0];
		const appsItems = appsSection.items;

		expect(appsSection).toBeDefined();
		expect(appsSection).toHaveProperty('id', 'apps');
		expect(appsItems).toMatchObject(appsActions);
	});

	it('should return max of 6 items on visibleActions and the rest items inside hiddenActions', () => {
		const { result } = renderHook(() => useRoomToolboxActions({ actions, openTab: () => undefined }), {
			wrapper: mockAppRoot()
				.wrap((children) => <FakeRoomProvider roomOverrides={{ t: 'c' }}>{children}</FakeRoomProvider>)
				.build(),
		});
		expect(result.current.hiddenActions.length).toBeGreaterThan(0);
		expect(result.current.visibleActions.length).toBe(6);
	});

	it('should return featured items inside featuredActions', () => {
		const { result } = renderHook(() => useRoomToolboxActions({ actions, openTab: () => undefined }), {
			wrapper: mockAppRoot()
				.wrap((children) => <FakeRoomProvider roomOverrides={{ t: 'c' }}>{children}</FakeRoomProvider>)
				.build(),
		});
		expect(result.current.featuredActions).toMatchObject(actions.filter((action) => action.featured));
	});

	describe('with roomToolboxLayout feature preview enabled', () => {
		const layoutSetting = (...scopes: object[]) => JSON.stringify(scopes);

		const mockLayoutConfig = layoutSetting({
			roomType: ['c'],
			maxVisibleNormal: 2,
			items: [
				{ id: 'team-info', featured: false, order: 1 },
				{ id: 'thread', featured: true, order: 10 },
				{ id: 'discussions', featured: false, order: 2 },
				{ id: 'rocket-search', featured: false, order: 3 },
			],
		});

		it('should respect custom featured and visible ordering for public channels', () => {
			const { result } = renderHook(() => useRoomToolboxActions({ actions, openTab: () => undefined }), {
				wrapper: mockAppRoot()
					.withSetting('Accounts_AllowFeaturePreview', true)
					.withUserPreference('featuresPreview', [{ name: 'roomToolboxLayout', value: true }])
					.withSetting('Room_Toolbox_Layout', mockLayoutConfig)
					.wrap((children) => <FakeRoomProvider roomOverrides={{ t: 'c' }}>{children}</FakeRoomProvider>)
					.build(),
			});

			expect(result.current.featuredActions.map((a) => a.id)).toEqual(['thread', 'start-call']);

			expect(result.current.visibleActions.map((a) => a.id)).toEqual(['team-info', 'discussions']);

			const hiddenIds = result.current.hiddenActions.flatMap((s) => s.items.map((i) => i.id));
			expect(hiddenIds).toContain('rocket-search');
		});

		describe('with a single setting scoped by room type', () => {
			const scopedSetting = layoutSetting(
				{
					roomType: ['c', 'p'],
					maxVisibleNormal: 1,
					items: [{ id: 'thread', featured: true, order: 1 }],
				},
				{
					roomType: ['d'],
					maxVisibleNormal: 1,
					items: [{ id: 'discussions', featured: false, order: 1 }],
				},
			);

			const renderForRoomType = (roomType: 'c' | 'p' | 'd' | 'l') =>
				renderHook(() => useRoomToolboxActions({ actions, openTab: () => undefined }), {
					wrapper: mockAppRoot()
						.withSetting('Accounts_AllowFeaturePreview', true)
						.withUserPreference('featuresPreview', [{ name: 'roomToolboxLayout', value: true }])
						.withSetting('Room_Toolbox_Layout', scopedSetting)
						.wrap((children) => <FakeRoomProvider roomOverrides={{ t: roomType }}>{children}</FakeRoomProvider>)
						.build(),
				});

			it.each(['c', 'p'] as const)('should apply the scope declaring both channel types to room type %s', (roomType) => {
				const { result } = renderForRoomType(roomType);

				expect(result.current.featuredActions.map((a) => a.id)).toEqual(['thread', 'start-call']);
			});

			it('should apply the direct message scope from the same setting', () => {
				const { result } = renderForRoomType('d');

				expect(result.current.visibleActions.map((a) => a.id)).toEqual(['discussions']);
			});

			it('should fall back to legacy behavior for a room type no scope declares', () => {
				const { result } = renderForRoomType('l');

				const expectedVisible = actions.filter((action) => !action.featured && action.type !== 'apps').slice(0, 6);
				expect(result.current.featuredActions.map((a) => a.id)).toEqual(['start-call']);
				expect(result.current.visibleActions.map((a) => a.id)).toEqual(expectedVisible.map((a) => a.id));
			});
		});

		it('should keep actions flagged as featured by themselves out of the visible row and the kebab menu', () => {
			const configWithoutStartCall = layoutSetting({
				roomType: ['c'],
				maxVisibleNormal: 1,
				items: [{ id: 'team-info', featured: false, order: 1 }],
			});
			const { result } = renderHook(() => useRoomToolboxActions({ actions, openTab: () => undefined }), {
				wrapper: mockAppRoot()
					.withSetting('Accounts_AllowFeaturePreview', true)
					.withUserPreference('featuresPreview', [{ name: 'roomToolboxLayout', value: true }])
					.withSetting('Room_Toolbox_Layout', configWithoutStartCall)
					.wrap((children) => <FakeRoomProvider roomOverrides={{ t: 'c' }}>{children}</FakeRoomProvider>)
					.build(),
			});

			expect(result.current.featuredActions.map((a) => a.id)).toEqual(['start-call']);
			expect(result.current.visibleActions.map((a) => a.id)).not.toContain('start-call');

			const hiddenIds = result.current.hiddenActions.flatMap((s) => s.items.map((i) => i.id));
			expect(hiddenIds).not.toContain('start-call');
		});

		it.each([
			['invalid JSON', '{ invalid json }'],
			['an empty array', '[]'],
			['a bare scope object instead of an array', JSON.stringify({ roomType: ['c'], maxVisibleNormal: 1, items: [{ id: 'team-info' }] })],
			['the legacy layouts wrapper', JSON.stringify({ layouts: [{ roomType: ['c'], maxVisibleNormal: 1 }] })],
			['non-array items', layoutSetting({ roomType: ['c'], items: {} })],
			['items with invalid item types', layoutSetting({ roomType: ['c'], items: [null] })],
			['a scope without roomType', layoutSetting({ maxVisibleNormal: 1, items: [] })],
			['an empty roomType', layoutSetting({ roomType: [], items: [] })],
			['an unsupported roomType', layoutSetting({ roomType: ['l'], items: [] })],
			['room types overlapping across scopes', layoutSetting({ roomType: ['c', 'p'] }, { roomType: ['c'] })],
			['a room type repeated inside one scope', layoutSetting({ roomType: ['c', 'c'] })],
		])('should fall back to legacy behavior if config is %s', (_, layoutConfigValue) => {
			const { result } = renderHook(() => useRoomToolboxActions({ actions, openTab: () => undefined }), {
				wrapper: mockAppRoot()
					.withSetting('Accounts_AllowFeaturePreview', true)
					.withUserPreference('featuresPreview', [{ name: 'roomToolboxLayout', value: true }])
					.withSetting('Room_Toolbox_Layout', layoutConfigValue)
					.wrap((children) => <FakeRoomProvider roomOverrides={{ t: 'c' }}>{children}</FakeRoomProvider>)
					.build(),
			});

			const expectedVisible = actions.filter((action) => !action.featured && action.type !== 'apps').slice(0, 6);
			expect(result.current.featuredActions.map((a) => a.id)).toEqual(['start-call']);
			expect(result.current.visibleActions.map((a) => a.id)).toEqual(expectedVisible.map((a) => a.id));
		});

		it('should fall back to legacy behavior if feature preview is disabled', () => {
			const { result } = renderHook(() => useRoomToolboxActions({ actions, openTab: () => undefined }), {
				wrapper: mockAppRoot()
					.withSetting('Accounts_AllowFeaturePreview', true)
					.withUserPreference('featuresPreview', [{ name: 'roomToolboxLayout', value: false }])
					.withSetting('Room_Toolbox_Layout', mockLayoutConfig)
					.wrap((children) => <FakeRoomProvider roomOverrides={{ t: 'c' }}>{children}</FakeRoomProvider>)
					.build(),
			});

			const expectedVisible = actions.filter((action) => !action.featured && action.type !== 'apps').slice(0, 6);
			expect(result.current.featuredActions.map((a) => a.id)).toEqual(['start-call']);
			expect(result.current.visibleActions.map((a) => a.id)).toEqual(expectedVisible.map((a) => a.id));
		});

		const collapsedLayoutContextValue: LayoutContextValue = {
			isEmbedded: false,
			showTopNavbarEmbeddedLayout: false,
			isTablet: false,
			isMobile: false,
			roomToolboxExpanded: false,
			navbar: {
				searchExpanded: false,
			},
			sidebar: {
				overlayed: false,
				setOverlayed: () => undefined,
				isCollapsed: false,
				shouldToggle: false,
				toggle: () => undefined,
				collapse: () => undefined,
				expand: () => undefined,
				close: () => undefined,
			},
			sidePanel: {
				displaySidePanel: true,
				closeSidePanel: () => undefined,
				openSidePanel: () => undefined,
			},
			size: {
				sidebar: '240px',
				contextualBar: '380px',
			},
			contextualBarPosition: 'relative',
			contextualBarExpanded: false,
			hiddenActions: {
				roomToolbox: [],
				messageToolbox: [],
				composerToolbox: [],
				userToolbox: [],
			},
		};

		describe('when a demoted action can not render as a menu item', () => {
			// mirrors useAppsRoomStarActions: renders itself, has no `action` and no `tabComponent`
			const renderOnlyAction = {
				id: 'ai-actions',
				title: 'AI_Actions',
				icon: 'stars',
				groups: ['channel'],
				featured: true,
				order: 3,
				renderToolboxItem: () => null,
			} as unknown as RoomToolboxActionConfig;

			const renderWithConfig = (config: object, layoutContextValue?: LayoutContextValue) => {
				const withLayout = (children: ReactNode) =>
					layoutContextValue ? <LayoutContext.Provider value={layoutContextValue}>{children}</LayoutContext.Provider> : children;

				return renderHook(() => useRoomToolboxActions({ actions: [...actions, renderOnlyAction], openTab: () => undefined }), {
					wrapper: mockAppRoot()
						.withSetting('Accounts_AllowFeaturePreview', true)
						.withUserPreference('featuresPreview', [{ name: 'roomToolboxLayout', value: true }])
						.withSetting('Room_Toolbox_Layout', layoutSetting({ roomType: ['c'], ...config }))
						.wrap((children) => withLayout(<FakeRoomProvider roomOverrides={{ t: 'c' }}>{children}</FakeRoomProvider>))
						.build(),
				});
			};

			const hiddenIdsOf = (result: { hiddenActions: { items: { id?: string }[] }[] }) =>
				result.hiddenActions.flatMap((s) => s.items.map((i) => i.id));

			it('should keep it in the visible row when it fits, honouring the configured order', () => {
				const { result } = renderWithConfig({
					maxVisibleNormal: 3,
					items: [
						{ id: 'team-info', featured: false, order: 2 },
						{ id: 'ai-actions', featured: false, order: 1 },
					],
				});

				expect(result.current.visibleActions.map((a) => a.id).slice(0, 2)).toEqual(['ai-actions', 'team-info']);
				expect(result.current.featuredActions.map((a) => a.id)).not.toContain('ai-actions');
				expect(hiddenIdsOf(result.current)).not.toContain('ai-actions');
			});

			it('should pull it back into the visible row when it would overflow into the kebab', () => {
				const { result } = renderWithConfig({
					maxVisibleNormal: 1,
					items: [
						{ id: 'team-info', featured: false, order: 1 },
						{ id: 'ai-actions', featured: false, order: 2 },
					],
				});

				expect(result.current.visibleActions.map((a) => a.id)).toContain('ai-actions');
				expect(hiddenIdsOf(result.current)).not.toContain('ai-actions');
			});

			it('should pin it to the featured row when the toolbox is collapsed and the visible row is gone', () => {
				const { result } = renderWithConfig(
					{
						maxVisibleNormal: 1,
						items: [
							{ id: 'team-info', featured: false, order: 1 },
							{ id: 'ai-actions', featured: false, order: 2 },
						],
					},
					collapsedLayoutContextValue,
				);

				expect(result.current.featuredActions.map((a) => a.id)).toContain('ai-actions');
				expect(result.current.visibleActions).toEqual([]);
				expect(hiddenIdsOf(result.current)).not.toContain('ai-actions');
			});
		});

		describe('when a demoted action that could be a menu item must always render itself', () => {
			// mirrors useVideoCallRoomAction: a split button that also has an `action`, refused while it is disabled
			const splitButtonAction = {
				id: 'start-video-call',
				title: 'Video_call',
				icon: 'video',
				groups: ['channel'],
				featured: true,
				order: 1,
				disabled: true,
				action: () => undefined,
				renderToolboxItem: () => null,
				alwaysRenderToolboxItem: true,
			} as unknown as RoomToolboxActionConfig;

			const config = layoutSetting({
				roomType: ['c'],
				maxVisibleNormal: 1,
				items: [
					{ id: 'team-info', featured: false, order: 1 },
					{ id: 'start-video-call', featured: false, order: 2 },
				],
			});

			const renderWithLayout = (layoutContextValue?: LayoutContextValue) => {
				const withLayout = (children: ReactNode) =>
					layoutContextValue ? <LayoutContext.Provider value={layoutContextValue}>{children}</LayoutContext.Provider> : children;

				return renderHook(() => useRoomToolboxActions({ actions: [...actions, splitButtonAction], openTab: () => undefined }), {
					wrapper: mockAppRoot()
						.withSetting('Accounts_AllowFeaturePreview', true)
						.withUserPreference('featuresPreview', [{ name: 'roomToolboxLayout', value: true }])
						.withSetting('Room_Toolbox_Layout', config)
						.wrap((children) => withLayout(<FakeRoomProvider roomOverrides={{ t: 'c' }}>{children}</FakeRoomProvider>))
						.build(),
				});
			};

			const hiddenIdsOf = (result: { hiddenActions: { items: { id?: string }[] }[] }) =>
				result.hiddenActions.flatMap((s) => s.items.map((i) => i.id));

			it('should pull it back into the visible row instead of the kebab', () => {
				const { result } = renderWithLayout();

				expect(result.current.visibleActions.map((a) => a.id)).toContain('start-video-call');
				expect(hiddenIdsOf(result.current)).not.toContain('start-video-call');
			});

			it('should pin it to the featured row when the toolbox is collapsed', () => {
				const { result } = renderWithLayout(collapsedLayoutContextValue);

				expect(result.current.featuredActions.map((a) => a.id)).toContain('start-video-call');
				expect(hiddenIdsOf(result.current)).not.toContain('start-video-call');
			});
		});

		it('should handle unexpanded layout properly (roomToolboxExpanded = false)', () => {
			const { result } = renderHook(() => useRoomToolboxActions({ actions, openTab: () => undefined }), {
				wrapper: mockAppRoot()
					.withSetting('Accounts_AllowFeaturePreview', true)
					.withUserPreference('featuresPreview', [{ name: 'roomToolboxLayout', value: true }])
					.withSetting('Room_Toolbox_Layout', mockLayoutConfig)
					.wrap((children) => (
						<LayoutContext.Provider value={collapsedLayoutContextValue}>
							<FakeRoomProvider roomOverrides={{ t: 'c' }}>{children}</FakeRoomProvider>
						</LayoutContext.Provider>
					))
					.build(),
			});

			expect(result.current.featuredActions.map((a) => a.id)).toEqual(['thread', 'start-call']);

			expect(result.current.visibleActions).toEqual([]);

			const hiddenIds = result.current.hiddenActions.flatMap((s) => s.items.map((i) => i.id));
			expect(hiddenIds).toContain('team-info');
			expect(hiddenIds).toContain('discussions');
			expect(hiddenIds).toContain('rocket-search');
		});
	});
});

const appsActions: RoomToolboxActionConfig[] = [
	{
		id: 'app1',
		title: 'app-42212581-0966-44aa-8366-b3e92aa00df4.action_button_label_files',
		groups: ['group', 'channel', 'live', 'team', 'direct', 'direct_multiple'],
		type: 'apps',
		icon: undefined as unknown as RoomToolboxActionConfig['icon'],
	},
	{
		id: 'app2',
		title: 'app-42212581-0966-44aa-8366-b3e92aa00df4.action_button_label_files',
		groups: ['group', 'channel', 'live', 'team', 'direct', 'direct_multiple'],
		type: 'apps',
		icon: undefined as unknown as RoomToolboxActionConfig['icon'],
	},
];

const baseActions: RoomToolboxActionConfig[] = [
	{
		id: 'team-info',
		groups: ['team'],
		anonymous: true,
		full: true,
		title: 'Teams_Info',
		icon: 'info-circled',
		order: 1,
	},
	{
		id: 'thread',
		groups: ['channel', 'group', 'direct', 'direct_multiple', 'team'],
		full: true,
		title: 'Threads',
		icon: 'thread',
		order: 2,
	},
	{
		id: 'team-channels',
		groups: ['team'],
		anonymous: true,
		full: true,
		title: 'Team_Channels',
		icon: 'hash',
		order: 2,
	},
	{
		id: 'discussions',
		groups: ['channel', 'group', 'direct', 'direct_multiple', 'team'],
		title: 'Discussions',
		icon: 'discussion',
		full: true,
		order: 3,
	},
	{
		id: 'start-call',
		title: 'Call',
		icon: 'phone',
		groups: ['direct', 'direct_multiple', 'group', 'team', 'channel', 'direct'],
		disabled: false,
		full: true,
		order: 4,
		featured: true,
	},
	{
		id: 'rocket-search',
		groups: ['channel', 'group', 'direct', 'direct_multiple', 'live', 'team'],
		title: 'Search_Messages',
		icon: 'magnifier',
		order: 5,
	},
	{
		id: 'mentions',
		groups: ['channel', 'group', 'team'],
		title: 'Mentions',
		icon: 'at',
		order: 6,
		type: 'organization',
	},
	{
		id: 'members-list',
		groups: ['channel', 'group', 'team'],
		title: 'Teams_members',
		icon: 'members',
		order: 7,
	},
	{
		id: 'uploaded-files-list',
		groups: ['channel', 'group', 'direct', 'direct_multiple', 'live', 'team'],
		title: 'Files',
		icon: 'clip',
		order: 8,
		type: 'organization',
	},
	{
		id: 'pinned-messages',
		groups: ['channel', 'group', 'direct', 'direct_multiple', 'team'],
		title: 'Pinned_Messages',
		icon: 'pin',
		order: 9,
		type: 'organization',
	},
	{
		id: 'starred-messages',
		groups: ['channel', 'group', 'direct', 'direct_multiple', 'team'],
		title: 'Starred_Messages',
		icon: 'star',
		order: 10,
		type: 'organization',
	},
	{
		id: 'keyboard-shortcut-list',
		groups: ['channel', 'group', 'direct', 'direct_multiple', 'team'],
		title: 'Keyboard_Shortcuts_Title',
		icon: 'keyboard',
		order: 99,
		type: 'customization',
	},
	{
		id: 'clean-history',
		groups: ['channel', 'group', 'team', 'direct_multiple', 'direct'],
		full: true,
		title: 'Prune_Messages',
		icon: 'eraser',
		order: 250,
		type: 'customization',
	},
];

// real toolbox actions open a contextual bar or run an action; keep fixtures faithful to that
const actions: RoomToolboxActionConfig[] = baseActions.map((action) => ({ tabComponent: MockTabComponent, ...action }));
