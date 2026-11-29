import type { ISidebarCategory } from '@rocket.chat/core-typings';
import { Menu, MenuItem, MenuSection, MenuSubmenuTrigger, ToggleSwitch } from '@rocket.chat/fuselage';
import { useStableCallback, useToggle } from '@rocket.chat/fuselage-hooks';
import { GenericMenuItem, useHandleMenuAction } from '@rocket.chat/ui-client';
import type { GenericMenuItemProps } from '@rocket.chat/ui-client';
import type { SubscriptionWithRoom } from '@rocket.chat/ui-contexts';
import { useUserPreference } from '@rocket.chat/ui-contexts';
import { memo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { isActivityFilterable } from './hooks/useActivityFilter';
import { getActivityFilterItemId, useActivityFilterItems } from './hooks/useActivityFilterItems';
import { useArchiveRoomsItems } from './hooks/useArchiveRoomsItems';
import { useCategoryModals } from './hooks/useCategoryModals';
import { useMarkGroupReadItem } from './hooks/useMarkGroupReadItem';
import { useMoveRoomCategory } from './hooks/useMoveRoomCategory';
import { useToggleUnreads } from './hooks/useToggleUnreads';
import { useCreateNewItems } from '../../navbar/NavBarPagesGroup/hooks/useCreateNewItems';
import { SIDEBAR_DYNAMIC_GROUP_KEYS } from '../hooks/useCategoryList';

type CategoryMenuProps = {
	category?: ISidebarCategory;
	groupKey: string;
	/** The group as its header names it. */
	groupTitle: string;
	/** Every room of the group, the ones the collapse or the filter leaves out included. */
	rooms: SubscriptionWithRoom[];
	showUnreads: boolean;
	keepUnreadsOnTop: boolean;
	activityFilterHours?: number;
	canMoveUp: boolean;
	canMoveDown: boolean;
	onMoveUp: () => void;
	onMoveDown: () => void;
	/** The user chose a window from the Filter submenu; `undefined` means "All". */
	onActivityFilterChange?: (activityFilterHours: number | undefined) => void;
};

const CategoryMenu = ({
	category,
	groupKey,
	groupTitle,
	rooms,
	showUnreads,
	keepUnreadsOnTop,
	activityFilterHours,
	canMoveUp,
	canMoveDown,
	onMoveUp,
	onMoveDown,
	onActivityFilterChange,
}: CategoryMenuProps) => {
	const { t } = useTranslation();
	const [isOpen, toggleOpen] = useToggle(false);
	const close = useCallback(() => toggleOpen(false), [toggleOpen]);

	const { openManage, openDelete } = useCategoryModals();
	const moveRoomCategory = useMoveRoomCategory();
	const { toggleShowUnreads, toggleKeepUnreadsOnTop } = useToggleUnreads();
	const sidebarShowUnread = useUserPreference<boolean>('sidebarShowUnread', false);
	const disableUnreadItems = Boolean(sidebarShowUnread);
	// Dynamic groups are pinned above the rest of the list and cannot be reordered by any means.
	const isReorderable = !SIDEBAR_DYNAMIC_GROUP_KEYS.includes(groupKey);
	// The Unread group already holds every unread room, so neither unread option changes anything there.
	const hasUnreadItems = groupKey !== 'Unread';

	const onCreateSuccess = async (rid: string, name?: string) => {
		if (!category) {
			return;
		}

		await moveRoomCategory.mutateAsync({ room: { rid, name, isFavorite: false }, target: category._id, silent: true });
	};

	const rawCreateItems = useCreateNewItems({ onCreateSuccess });
	const createItems = category ? rawCreateItems : [];

	const handleToggleShowUnreads = () => {
		void toggleShowUnreads(category?._id ?? groupKey);
	};
	const handleToggleKeepUnreadsOnTop = () => {
		void toggleKeepUnreadsOnTop(category?._id ?? groupKey);
	};

	const orderItems: GenericMenuItemProps[] = isReorderable
		? [
				{
					id: 'move-up',
					icon: 'arrow-up',
					content: t('Move_up'),
					disabled: !canMoveUp,
					onClick: () => {
						close();
						onMoveUp();
					},
				},
				{
					id: 'move-down',
					icon: 'arrow-down',
					content: t('Move_down'),
					disabled: !canMoveDown,
					onClick: () => {
						close();
						onMoveDown();
					},
				},
			]
		: [];

	const manageItems: GenericMenuItemProps[] = category
		? [
				{
					id: 'manage',
					icon: 'cog',
					content: t('Manage'),
					onClick: () => {
						close();
						openManage(category);
					},
				},
				{
					id: 'delete',
					icon: 'trash',
					content: t('Delete'),
					onClick: () => {
						close();
						openDelete(category);
					},
				},
			]
		: [];

	const markGroupReadItem = useMarkGroupReadItem({ groupTitle, rooms, onOpen: close });

	const unreadItems: GenericMenuItemProps[] = hasUnreadItems
		? [
				markGroupReadItem,
				{
					id: 'show-unreads',
					icon: 'flag',
					content: t('Always_display'),
					onClick: handleToggleShowUnreads,
					addon: <ToggleSwitch disabled={disableUnreadItems} checked={!disableUnreadItems && showUnreads} onChange={() => undefined} />,
					disabled: disableUnreadItems,
					tooltip: disableUnreadItems ? t('Disabled_by_unread_group_see_display_options') : undefined,
				},
				{
					id: 'keep-unreads-on-top',
					icon: 'sort-amount-down',
					content: t('Keep_on_top'),
					onClick: handleToggleKeepUnreadsOnTop,
					addon: (
						<ToggleSwitch disabled={disableUnreadItems} checked={!disableUnreadItems && keepUnreadsOnTop} onChange={() => undefined} />
					),
					disabled: disableUnreadItems,
					tooltip: disableUnreadItems ? t('Disabled_by_unread_group_see_display_options') : undefined,
				},
			]
		: [];

	// Stable, so the filter items are rebuilt only when the group or its filter changes, not on every render.
	const handleActivityFilterChoice = useStableCallback((hours: number | undefined) => {
		close();
		onActivityFilterChange?.(hours);
	});
	const filterItems = useActivityFilterItems(groupKey, activityFilterHours, handleActivityFilterChoice);
	const activityFilterItems = isActivityFilterable(groupKey) ? filterItems : [];
	const archiveItems = useArchiveRoomsItems({ groupKey, groupTitle, rooms, onOpen: close });

	const allItems = [
		...orderItems,
		...(category ? manageItems : []),
		...createItems,
		...activityFilterItems,
		...archiveItems,
		...unreadItems,
	];
	const hasMainSection = orderItems.length > 0 || Boolean(category) || activityFilterItems.length > 0 || archiveItems.length > 0;
	const disabledKeys = allItems.filter(({ disabled }) => disabled).map(({ id }) => id);

	const handleAction = useHandleMenuAction(allItems);

	return (
		<Menu
			icon='kebab'
			title={t('Options')}
			size='mini'
			selectionMode='multiple'
			isOpen={isOpen}
			onOpenChange={toggleOpen}
			{...(disabledKeys.length ? { disabledKeys } : {})}
			onAction={handleAction}
		>
			{[
				...(hasMainSection
					? [
							<MenuSection key='main' aria-label={t('Options')}>
								<>
									{orderItems.map((item) => (
										<MenuItem key={item.id}>
											<GenericMenuItem {...item} />
										</MenuItem>
									))}
									{category && createItems.length > 0 && (
										<MenuSubmenuTrigger key='create-new' textValue={t('Create_new')}>
											<MenuItem aria-label={t('Create_new')}>
												<GenericMenuItem id='create-new' icon='plus' content={t('Create_new')} />
											</MenuItem>
											<MenuSection items={createItems}>
												{(item) => (
													<MenuItem key={item.id}>
														<GenericMenuItem {...item} />
													</MenuItem>
												)}
											</MenuSection>
										</MenuSubmenuTrigger>
									)}
									{category &&
										manageItems.map((item) => (
											<MenuItem key={item.id}>
												<GenericMenuItem {...item} />
											</MenuItem>
										))}
									{activityFilterItems.length > 0 && (
										<MenuSubmenuTrigger
											key='activity-filter'
											textValue={t('Filter')}
											selectionMode='single'
											selectedKeys={[getActivityFilterItemId(activityFilterHours)]}
										>
											<MenuItem aria-label={t('Filter')}>
												<GenericMenuItem id='activity-filter' icon='clock' content={t('Filter')} />
											</MenuItem>
											<MenuSection items={filterItems}>
												{(item) => (
													<MenuItem key={item.id} textValue={typeof item.content === 'string' ? item.content : undefined}>
														<GenericMenuItem {...item} />
													</MenuItem>
												)}
											</MenuSection>
										</MenuSubmenuTrigger>
									)}
									{archiveItems.map((item) => (
										<MenuItem key={item.id}>
											<GenericMenuItem {...item} />
										</MenuItem>
									))}
								</>
							</MenuSection>,
						]
					: []),
				...(unreadItems.length
					? [
							<MenuSection key='unreads' title={t('Unreads')} items={unreadItems}>
								{(item: GenericMenuItemProps) => (
									<MenuItem key={item.id}>
										<GenericMenuItem {...item} />
									</MenuItem>
								)}
							</MenuSection>,
						]
					: []),
			]}
		</Menu>
	);
};

export default memo(CategoryMenu);
