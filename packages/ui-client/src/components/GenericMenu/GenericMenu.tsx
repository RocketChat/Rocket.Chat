import { IconButton, MenuItem, MenuSection, Menu } from '@rocket.chat/fuselage';
import type { MenuSectionProps } from '@rocket.chat/fuselage';
import { cloneElement, type ComponentProps, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import type { GenericMenuItemProps } from './GenericMenuItem';
import GenericMenuItem from './GenericMenuItem';
import { useHandleMenuAction } from './hooks/useHandleMenuAction';

type GenericMenuCommonProps = {
	title: string;
	icon?: ComponentProps<typeof IconButton>['icon'];
	disabled?: boolean;
	callbackAction?: () => void;
	isOpen?: boolean;
};

type GenericMenuSection = {
	title?: ReactNode;
	items: GenericMenuItemProps[];
	permission?: boolean | '' | 0 | null | undefined;
	/** How the rows of this section are picked, apart from the menu: `none` makes them plain commands. Left out, the section follows the menu. */
	selectionMode?: MenuSectionProps<GenericMenuItemProps>['selectionMode'];
	/** The rows of this section shown as picked, when it has a `selectionMode` of its own. */
	selectedKeys?: MenuSectionProps<GenericMenuItemProps>['selectedKeys'];
};

type GenericMenuConditionalProps =
	| {
			sections?: GenericMenuSection[];
			items?: never;
	  }
	| {
			items?: GenericMenuItemProps[];
			sections?: never;
	  };

export type GenericMenuProps = GenericMenuCommonProps & GenericMenuConditionalProps & Omit<ComponentProps<typeof Menu>, 'children'>;

const GenericMenu = ({ title, icon = 'menu', disabled, onAction, callbackAction, button, className, ...props }: GenericMenuProps) => {
	const { t, i18n } = useTranslation();

	const sections = 'sections' in props && props.sections;
	const items = 'items' in props && props.items;

	const itemsList = sections ? sections.flatMap(({ items }) => items) : items || [];

	const disabledKeys = itemsList.filter(({ disabled }) => disabled).map(({ id }) => id);
	const handleAction = useHandleMenuAction(itemsList || [], callbackAction);

	const hasIcon = itemsList.some(({ icon }) => icon);
	const handleItems = (items: GenericMenuItemProps[]) =>
		hasIcon ? items.map((item) => ({ ...item, gap: item.gap ?? (!item.icon && !item.status) })) : items;

	const isMenuEmpty = !(sections && sections.length > 0) && !(items && items.length > 0);

	if (isMenuEmpty || disabled) {
		if (button) {
			// FIXME: deprecate prop `button` as there's no way to ensure it is actually a button
			// (e.g cloneElement could be passing props to a fragment)
			return cloneElement(button, { size: button.props.size ?? 'small', icon, disabled, title, className } as any);
		}

		return <IconButton size='small' icon={icon} className={className} title={title} disabled />;
	}

	return (
		<>
			{sections && (
				<Menu
					icon={icon}
					title={i18n.exists(title) ? t(title) : title}
					onAction={onAction || handleAction}
					className={className}
					button={button}
					{...(disabledKeys && { disabledKeys })}
					{...props}
				>
					{sections.map(({ title, items, selectionMode, selectedKeys }, key) => (
						<MenuSection
							title={typeof title === 'string' && i18n.exists(title) ? t(title) : title}
							items={handleItems(items)}
							key={typeof title === 'string' ? `${title}-${key}` : key}
							selectionMode={selectionMode}
							selectedKeys={selectedKeys}
						>
							{(item) => (
								<MenuItem key={item.id} {...(item.textValue && { textValue: item.textValue })}>
									<GenericMenuItem {...item} />
								</MenuItem>
							)}
						</MenuSection>
					))}
				</Menu>
			)}
			{items && (
				<Menu
					icon={icon}
					title={i18n.exists(title) ? t(title) : title}
					onAction={onAction || handleAction}
					className={className}
					button={button}
					{...(disabledKeys && { disabledKeys })}
					{...props}
				>
					{handleItems(items).map((item) => (
						<MenuItem key={item.id} {...(item.textValue && { textValue: item.textValue })}>
							<GenericMenuItem {...item} />
						</MenuItem>
					))}
				</Menu>
			)}
		</>
	);
};

export default GenericMenu;
