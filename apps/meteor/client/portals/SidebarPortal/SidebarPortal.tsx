import { Box } from '@rocket.chat/fuselage';
import { useLayout } from '@rocket.chat/ui-contexts';
import type { ReactNode } from 'react';
import { memo, useEffect } from 'react';
import { createPortal } from 'react-dom';

export type SidebarPortalProps = {
	/** Keeps the sidebar at its narrowest width on wide screens while this content covers it. */
	fixedWidth?: boolean;
	children: ReactNode;
};

const SidebarPortal = ({ fixedWidth = false, children }: SidebarPortalProps) => {
	const sidebarRoot = document.getElementById('sidebar-region');
	const {
		sidebar: { setOverlayed, setFixedWidth },
	} = useLayout();

	useEffect(() => {
		if (sidebarRoot) {
			setOverlayed(true);
		}

		return () => setOverlayed(false);
	}, [setOverlayed, sidebarRoot]);

	useEffect(() => {
		if (!sidebarRoot || !fixedWidth) {
			return;
		}

		setFixedWidth(true);
		return () => setFixedWidth(false);
	}, [setFixedWidth, sidebarRoot, fixedWidth]);

	if (!sidebarRoot) {
		return null;
	}

	return <>{createPortal(<Box className='sidebar-region-item flex-nav'>{children}</Box>, sidebarRoot)}</>;
};

export default memo(SidebarPortal);
