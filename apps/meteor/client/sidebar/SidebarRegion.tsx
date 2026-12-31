import { FocusScope } from '@react-aria/focus';
import { css } from '@rocket.chat/css-in-js';
import { Box } from '@rocket.chat/fuselage';
import { useLayout } from '@rocket.chat/ui-contexts';
import { memo } from 'react';

import Sidebar from './Sidebar';

type SidebarRegionProps = {
	collapsed?: boolean;
};

const SidebarRegion = ({ collapsed = false }: SidebarRegionProps) => {
	const { sidebar } = useLayout();

	const sidebarMobileClass = css`
		position: absolute;
		user-select: none;
		transform: translate3d(-100%, 0, 0);
		-webkit-tap-highlight-color: rgba(0, 0, 0, 0);
		-webkit-user-drag: none;
		touch-action: pan-y;
		will-change: transform;

		.rtl & {
			transform: translate3d(200%, 0, 0);

			&.opened {
				box-shadow: rgba(0, 0, 0, 0.3) 0px 0px 15px 1px;
				transform: translate3d(0px, 0px, 0px);
			}
		}
	`;

	const sideBarStyle = css`
		position: relative;
		z-index: 2;
		display: flex;
		flex-direction: column;
		height: 100%;
		user-select: none;
		transition: transform 0.3s;
		width: var(--sidebar-width);
		min-width: var(--sidebar-width);

		> .sidebar-region-item:not(:last-child) {
			visibility: hidden;
		}

		&.opened {
			box-shadow: rgba(0, 0, 0, 0.3) 0px 0px 15px 1px;
			transform: translate3d(0px, 0px, 0px);
		}
			[data-unread="true"] .rcx-sidebar-v2-item__title {
        font-weight: bold !important;
    }

		&:not(:has(.rcx-sidebar__fixed-width)) {
			// 1600px to 1919px
			// using em unit base 16
			@media (min-width: 100em) {
				width: var(--sidebar-md-width);
				min-width: var(--sidebar-md-width);
			}

			// 1920px and up
			// using em unit base 16
			@media (min-width: 120em) {
				width: var(--sidebar-lg-width);
				min-width: var(--sidebar-lg-width);
			}
		}

		&.collapsed {
			display: none;
		}
	`;

	const sidebarWrapStyle = css`
		position: absolute;
		z-index: 1;
		top: 0;
		left: 0;
		height: 100%;
		user-select: none;
		transition: opacity 0.3s;
		-webkit-tap-highlight-color: rgba(0, 0, 0, 0);
		touch-action: pan-y;
		-webkit-user-drag: none;

		&.opened {
			width: 100%;
			background-color: rgb(0, 0, 0);
			opacity: 0.8;
		}
	`;

	return (
		<FocusScope>
			<Box
				id='sidebar-region'
				className={[
					!sidebar.isCollapsed && sidebar.shouldToggle && 'opened',
					sideBarStyle,
					sidebar.shouldToggle && sidebarMobileClass,
					collapsed && 'collapsed',
				].filter(Boolean)}
			>
				<Sidebar />
			</Box>
			{sidebar.shouldToggle && (
				<Box className={[sidebarWrapStyle, !sidebar.isCollapsed && 'opened'].filter(Boolean)} onClick={() => sidebar.toggle()} />
			)}
		</FocusScope>
	);
};

export default memo(SidebarRegion);
