import type { Keys as IconName } from '@rocket.chat/icons';
import { createContext } from 'react';
import type { ReactNode, ComponentType } from 'react';

import type { TranslationKey } from './TranslationContext';

export type RenderToolboxItemParams = RoomToolboxActionConfig & {
	className?: string;
	toolbox: RoomToolboxContextValue;
};

export type RoomToolboxActionConfig = {
	id: string;
	icon: IconName;
	title: TranslationKey;
	anonymous?: boolean;
	tooltip?: string;
	disabled?: boolean;
	full?: true;
	order?: number;
	groups: Array<'group' | 'channel' | 'live' | 'direct' | 'direct_multiple' | 'team'>;
	hotkey?: string;
	action?: () => void;
	featured?: boolean;
	renderToolboxItem?: (params: RenderToolboxItemParams) => ReactNode;
	/** Drawn by `renderToolboxItem` wherever the layout puts it, never turned into a menu entry. */
	alwaysRenderToolboxItem?: boolean;
	tabComponent?: ComponentType<{
		onClickBack?: () => void;
	}>;
	type?: 'organization' | 'communication' | 'customization' | 'apps' | 'moderation';
	variant?: 'danger';
};

export type RoomToolboxContextValue = {
	actions: RoomToolboxActionConfig[];
	tab?: RoomToolboxActionConfig;
	context?: string;
	openTab: (actionId: string, context?: string) => void;
	closeTab: () => void;
};

export const RoomToolboxContext = createContext<RoomToolboxContextValue>({
	actions: [],
	openTab: () => undefined,
	closeTab: () => undefined,
});
