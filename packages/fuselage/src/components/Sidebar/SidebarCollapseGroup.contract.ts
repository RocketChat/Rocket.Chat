import type { ReactNode } from 'react';

import type { ContainerContract } from '../../types/Container.contract';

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
	menu?: ReactNode;
	/** Dims the whole group while it is being dragged. */
	dragging?: boolean;
	onToggle?: (expanded: boolean) => void;
};
