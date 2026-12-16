import { Menu, MenuItem, MenuSection, MenuSubmenuTrigger } from '@rocket.chat/fuselage';
import type { MenuProps } from '@rocket.chat/fuselage';
import { GenericMenuItem, useHandleMenuAction } from '@rocket.chat/ui-client';
import type { GenericMenuItemProps } from '@rocket.chat/ui-client';
import type { ElementType } from 'react';
import { useTranslation } from 'react-i18next';

import { useAllGroupsItems } from '../../sidebar/categories/hooks/useAllGroupsItems';
import { useSortMenu } from './hooks/useSortMenu';

type DisplayMenuProps = {
	is?: ElementType;
	placement?: MenuProps<object>['placement'];
	title?: string;
	className?: string;
};

const DisplayMenu = ({ is, placement, title, className }: DisplayMenuProps) => {
	const { t } = useTranslation();
	const sections = useSortMenu();
	const allGroups = useAllGroupsItems();

	const allItems = [...sections.flatMap(({ items }) => items), ...allGroups.filterItems, ...allGroups.unreadItems];
	const disabledKeys = allItems.filter(({ disabled }) => disabled).map(({ id }) => id);
	const handleAction = useHandleMenuAction(allItems);

	// An item without an icon keeps the column, so the labels line up with the ones that have one.
	const hasIcon = allItems.some(({ icon }) => icon);
	const withGap = (item: GenericMenuItemProps) => (hasIcon ? { ...item, gap: item.gap ?? (!item.icon && !item.status) } : item);

	return (
		<Menu
			icon='sort'
			title={title ?? t('Display')}
			is={is}
			placement={placement}
			className={className}
			selectionMode='multiple'
			{...(disabledKeys.length ? { disabledKeys } : {})}
			onAction={handleAction}
		>
			{[
				...sections.map(({ title, items }) => (
					<MenuSection key={title} title={title} items={items.map(withGap)}>
						{(item) => (
							<MenuItem key={item.id} textValue={item.textValue ?? (typeof item.content === 'string' ? item.content : undefined)}>
								<GenericMenuItem {...item} />
							</MenuItem>
						)}
					</MenuSection>
				)),
				<MenuSection key='all-groups' aria-label={t('All_groups')}>
					<MenuSubmenuTrigger
						key='all-groups'
						textValue={t('All_groups')}
						selectionMode='multiple'
						selectedKeys={allGroups.selectedKeys}
						disabledKeys={allGroups.disabledKeys}
					>
						<MenuItem>
							<GenericMenuItem id='all-groups' icon='customize' content={t('All_groups')} />
						</MenuItem>
						<MenuSection title={t('Filter')} items={allGroups.filterItems}>
							{(item) => (
								<MenuItem key={item.id} textValue={typeof item.content === 'string' ? item.content : undefined}>
									<GenericMenuItem {...item} />
								</MenuItem>
							)}
						</MenuSection>
						<MenuSection title={t('Unreads')} items={allGroups.unreadItems}>
							{(item) => (
								<MenuItem key={item.id} textValue={typeof item.content === 'string' ? item.content : undefined}>
									<GenericMenuItem {...item} />
								</MenuItem>
							)}
						</MenuSection>
					</MenuSubmenuTrigger>
				</MenuSection>,
			]}
		</Menu>
	);
};

export default DisplayMenu;
