import { SidebarAction } from '@rocket.chat/fuselage';
import type { HTMLAttributes } from 'react';

import DisplayMenu from './DisplayMenu';

export type NavBarItemSortProps = Omit<HTMLAttributes<HTMLElement>, 'is'>;

const NavBarItemSort = (props: NavBarItemSortProps) => <DisplayMenu is={SidebarAction} {...props} />;

export default NavBarItemSort;
