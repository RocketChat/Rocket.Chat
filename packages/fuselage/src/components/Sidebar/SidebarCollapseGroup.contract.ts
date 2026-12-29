import type { ReactNode } from 'react';

import type { ContainerContract } from '../../types/Container.contract.js';

export type SidebarCollapseGroupContract = ContainerContract & {
	title: string;
	expanded?: boolean;
	defaultExpanded?: boolean;
	noncollapsible?: boolean;
	/** The tab index of the header's toggle. */
	tabIndex?: number;
	/** Dims the title of a collapsed group that holds no rooms. */
	empty?: boolean;
	/** Shown beside the title while the group is collapsed. */
	badge?: ReactNode;
	/** Controls shown right after the title, such as a filter toggle. They sit outside the button that collapses the group. */
	actions?: ReactNode;
	menu?: ReactNode;
	/** Dims the whole group while it is being dragged. */
	dragging?: boolean;
	onToggle?: (expanded: boolean) => void;
};
