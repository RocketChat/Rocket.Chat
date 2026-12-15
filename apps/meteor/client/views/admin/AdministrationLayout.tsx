import type { ReactNode } from 'react';

import SidebarPortal from '../../portals/SidebarPortal';
import AdminSidebar from './sidebar/AdminSidebar';

export type AdministrationLayoutProps = {
	children?: ReactNode;
};

const AdministrationLayout = ({ children }: AdministrationLayoutProps) => {
	return (
		<>
			<SidebarPortal>
				<AdminSidebar />
			</SidebarPortal>
			{children}
		</>
	);
};

export default AdministrationLayout;
