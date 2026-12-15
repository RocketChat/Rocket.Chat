import type { ExperimentalTabElement } from '../elements/ExperimentalTabElement.js';
import type { LayoutBlockish } from '../LayoutBlockish.js';

export type ExperimentalTabNavigationBlock = LayoutBlockish<{
	type: 'tab_navigation';
	tabs: readonly ExperimentalTabElement[];
}>;
