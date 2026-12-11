import { createContext } from 'react';

export type UiKitAction = { appId?: string; blockId?: string; actionId: string; value?: string | string[] | number };

export type UiKitTheme = 'light' | 'dark';

export type UiKitContextValue = {
	surface: 'message';
	theme: UiKitTheme;
	onAction: (action: UiKitAction) => void;
};

export const UiKitContext = createContext<UiKitContextValue>({ surface: 'message', theme: 'light', onAction: () => undefined });
